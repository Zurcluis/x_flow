import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import {
  createHash,
  randomBytes,
  scrypt as scryptCb,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { getDb } from "@/lib/db";
import { canSeeFinancials, hasRole, type OrganizationRole } from "@/lib/roles";
import { validateNewPassword } from "@/lib/password-policy";
import {
  consumeDbRateLimit,
  extractClientIp,
  verifyTurnstileIfConfigured,
} from "@/server/security/anti-bot";

export type { OrganizationRole } from "@/lib/roles";
export { canSeeFinancials } from "@/lib/roles";

export const SESSION_COOKIE = "xflow_session";
const SESSION_TTL_DAYS = 30;

export interface AuthContext {
  profileId: string;
  name: string;
  email: string;
  role: OrganizationRole;
  organizationId: string;
  mustChangePassword: boolean;
}

export type PublicTokenKind =
  | "quote"
  | "checkin"
  | "delivery"
  | "warranty"
  | "qc_certificate";

const scrypt = promisify(scryptCb) as (
  password: string | Buffer,
  salt: string | Buffer,
  keylen: number,
  options: { N: number; r: number; p: number }
) => Promise<Buffer>;

export interface ParsedPasswordHash {
  N: number;
  r: number;
  p: number;
  saltHex: string;
  hashHex: string;
}

export function encodePasswordHash(
  N: number,
  r: number,
  p: number,
  saltHex: string,
  hashHex: string
): string {
  return `scrypt:${N}:${r}:${p}:${saltHex}:${hashHex}`;
}

export function parsePasswordHash(stored: string): ParsedPasswordHash | null {
  const parts = stored.split(":");
  if (parts.length !== 6 || parts[0] !== "scrypt") return null;
  const [, n, r, p, saltHex, hashHex] = parts;
  const N = Number(n);
  const rr = Number(r);
  const pp = Number(p);
  if (!Number.isInteger(N) || !Number.isInteger(rr) || !Number.isInteger(pp)) return null;
  if (!saltHex || !/^[0-9a-f]+$/i.test(saltHex)) return null;
  if (!hashHex || !/^[0-9a-f]+$/i.test(hashHex)) return null;
  return { N, r: rr, p: pp, saltHex, hashHex };
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password.normalize("NFKC"), salt, 64, { N: 16384, r: 8, p: 1 });
  return encodePasswordHash(16384, 8, 1, salt.toString("hex"), hash.toString("hex"));
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parsed = parsePasswordHash(stored);
  if (!parsed) return false;
  try {
    const hash = await scrypt(
      password.normalize("NFKC"),
      Buffer.from(parsed.saltHex, "hex"),
      parsed.hashHex.length / 2,
      { N: parsed.N, r: parsed.r, p: parsed.p }
    );
    const expected = Buffer.from(parsed.hashHex, "hex");
    return hash.length === expected.length && timingSafeEqual(hash, expected);
  } catch {
    return false;
  }
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_EMAIL_MAX = 20;
const RATE_LIMIT_WINDOW_MINUTES = 15;
const RATE_LIMIT_WINDOW_MS = RATE_LIMIT_WINDOW_MINUTES * 60 * 1000;
const MAX_RATE_BUCKETS = 10_000;

export function consumeRateLimitAttempt(key: string): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    if (!bucket && rateBuckets.size >= MAX_RATE_BUCKETS) {
      const oldestKey = rateBuckets.keys().next().value;
      if (oldestKey !== undefined) rateBuckets.delete(oldestKey);
    }
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= RATE_LIMIT_MAX;
}

export function clearRateLimitKey(key: string): void {
  rateBuckets.delete(key);
}

export function buildRateLimitKey(ip: string | null, email: string): string {
  return `${ip ?? "unknown"}:${email.trim().toLowerCase()}`;
}

async function clientIpFromRequest(): Promise<string | null> {
  try {
    const h = await headers();
    const ip = extractClientIp(h);
    return ip === "unknown" ? null : ip;
  } catch {
    return null;
  }
}

export interface LoginFailure {
  error: string;
}

export async function loginAndCreateSession(
  email: string,
  password: string,
  options?: { turnstileToken?: string; website?: string }
): Promise<AuthContext | LoginFailure> {
  if (options?.website && options.website.trim().length > 0) {
    return { error: "Pedido inválido." };
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !password) {
    return { error: "Introduz o email e a password." };
  }

  const ip = await clientIpFromRequest();
  const turnstile = await verifyTurnstileIfConfigured(options?.turnstileToken, ip ?? undefined);
  if (!turnstile.ok) {
    return { error: turnstile.error ?? "Verificação anti-bot inválida." };
  }

  const rateKey = buildRateLimitKey(ip, normalizedEmail);
  if (!consumeRateLimitAttempt(rateKey)) {
    return { error: "Demasiadas tentativas. Tenta novamente dentro de 15 minutos." };
  }

  const db = getDb();
  const client = await db.connect();
  try {
    try {
      const orgLookup = await client.query<{ id: string }>(
        "SELECT id FROM organizations WHERE slug = 'x-motion' LIMIT 1"
      );
      const rateOrgId = orgLookup.rows[0]?.id;
      if (rateOrgId) {
        await client.query("SELECT set_config('app.current_organization_id', $1, false)", [
          rateOrgId,
        ]);
        const ipAllowed = await consumeDbRateLimit(client, {
          organizationId: rateOrgId,
          bucket: `login:ip:${createHash("sha256").update(rateKey).digest("hex")}`,
          maxAttempts: RATE_LIMIT_MAX,
          windowMinutes: RATE_LIMIT_WINDOW_MINUTES,
        });
        const emailAllowed = await consumeDbRateLimit(client, {
          organizationId: rateOrgId,
          bucket: `login:email:${createHash("sha256").update(normalizedEmail).digest("hex")}`,
          maxAttempts: RATE_LIMIT_EMAIL_MAX,
          windowMinutes: RATE_LIMIT_WINDOW_MINUTES,
        });
        if (!ipAllowed || !emailAllowed) {
          return { error: "Demasiadas tentativas. Tenta novamente dentro de 15 minutos." };
        }
      }
    } catch {
      // Fallback to in-memory limiter if api_rate_limits is not yet present
    }
    await client.query("SELECT set_config('app.auth_lookup_email', $1, false)", [
      normalizedEmail,
    ]);
    const profileRes = await client.query<{
      id: string;
      name: string;
      email: string;
      password_hash: string | null;
      must_change_password: boolean;
    }>(
      `SELECT p.id, p.name, p.email, p.password_hash, p.must_change_password
       FROM profiles p
       WHERE lower(p.email) = current_setting('app.auth_lookup_email', true)
       LIMIT 1`
    );
    const profile = profileRes.rows[0];
    const valid =
      profile?.password_hash != null && (await verifyPassword(password, profile.password_hash));
    if (!valid) {
      await verifyPassword(password, await getDummyPasswordHash());
      return { error: "Credenciais inválidas." };
    }

    await client.query("SELECT set_config('app.current_profile_id', $1, false)", [profile.id]);
    const orgRes = await client.query<{ organization_id: string; role: string }>(
      `SELECT m.organization_id, m.role
       FROM organization_memberships m
       WHERE m.profile_id = current_setting('app.current_profile_id', true)::uuid
         AND m.status = 'active'
       ORDER BY m.created_at
       LIMIT 1`
    );
    const membership = orgRes.rows[0];
    const organizationId = membership?.organization_id;
    if (!organizationId) {
      return { error: "Não tens organização associada. Contacta o administrador." };
    }

    const requestMeta = await requestIdentity();
    const token = randomBytes(32).toString("base64url");
    await client.query(
      `INSERT INTO auth_sessions
        (profile_id, organization_id, token_hash, user_agent, ip_address, expires_at)
       VALUES ($1, $2, $3, $4, $5, NOW() + interval '30 days')`,
      [profile.id, organizationId, hashSessionToken(token), requestMeta.userAgent, requestMeta.ip]
    );
    await client.query("UPDATE profiles SET last_login_at = NOW() WHERE id = $1", [profile.id]);

    const store = await cookies();
    store.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_TTL_DAYS * 24 * 3600,
    });
    clearRateLimitKey(rateKey);

    return {
      profileId: profile.id,
      name: profile.name,
      email: profile.email,
      role: membership.role as OrganizationRole,
      organizationId,
      mustChangePassword: Boolean(profile.must_change_password),
    };
  } finally {
    await client.query("RESET app.current_profile_id").catch(() => {});
    await client.query("RESET app.auth_lookup_email").catch(() => {});
    client.release();
  }
}

async function requestIdentity(): Promise<{ userAgent: string | null; ip: string | null }> {
  try {
    const h = await headers();
    const ip = extractClientIp(h);
    return {
      userAgent: h.get("user-agent"),
      ip: ip === "unknown" ? null : ip,
    };
  } catch {
    return { userAgent: null, ip: null };
  }
}

let dummyHashPromise: Promise<string> | null = null;

function getDummyPasswordHash(): Promise<string> {
  if (!dummyHashPromise) {
    dummyHashPromise = hashPassword("xflow-no-user-placeholder");
  }
  return dummyHashPromise;
}

async function resolveSessionByToken(
  token: string
): Promise<{ profileId: string; organizationId: string; sessionId: string } | null> {
  const tokenHash = hashSessionToken(token);
  const client = await getDb().connect();
  let tainted = false;
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.session_token_hash', $1, true)", [tokenHash]);
    const { rows } = await client.query<{
      id: string;
      profile_id: string;
      organization_id: string;
    }>(
      `SELECT id, profile_id, organization_id FROM auth_sessions
       WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > NOW()`,
      [tokenHash]
    );
    await client.query("COMMIT");
    const row = rows[0];
    if (!row) return null;
    return {
      profileId: row.profile_id,
      organizationId: row.organization_id,
      sessionId: row.id,
    };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {
      tainted = true;
    });
    throw err;
  } finally {
    client.release(tainted);
  }
}

async function loadAuthContext(
  profileId: string,
  organizationId: string
): Promise<AuthContext | null> {
  const client = await getDb().connect();
  let tainted = false;
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.current_profile_id', $1, true)", [profileId]);
    await client.query("SELECT set_config('app.current_organization_id', $1, true)", [
      organizationId,
    ]);
    const { rows } = await client.query<{
      profile_id: string;
      name: string;
      email: string;
      role: string;
      must_change_password: boolean;
    }>(
      `SELECT p.id AS profile_id, p.name, p.email, m.role, p.must_change_password
       FROM profiles p
       JOIN organization_memberships m ON m.profile_id = p.id
       WHERE p.id = $1 AND m.organization_id = $2 AND m.status = 'active'
       LIMIT 1`,
      [profileId, organizationId]
    );
    await client.query("COMMIT");
    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      profileId: r.profile_id,
      name: r.name,
      email: r.email,
      role: r.role as OrganizationRole,
      organizationId,
      mustChangePassword: Boolean(r.must_change_password),
    };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {
      tainted = true;
    });
    throw err;
  } finally {
    client.release(tainted);
  }
}

export async function getOptionalAuth(): Promise<AuthContext | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await resolveSessionByToken(token);
  if (!session) return null;
  return loadAuthContext(session.profileId, session.organizationId);
}

export async function requireAuth(): Promise<AuthContext> {
  const auth = await getOptionalAuth();
  if (!auth) {
    redirect("/login");
  }
  if (auth.mustChangePassword) {
    redirect("/change-password");
  }
  return auth;
}

export async function requireRole(
  allowed: readonly OrganizationRole[]
): Promise<AuthContext> {
  const auth = await requireAuth();
  if (!hasRole(auth.role, allowed)) {
    redirect("/");
  }
  return auth;
}

export function assertFinancialAccess(auth: AuthContext): void {
  if (!canSeeFinancials(auth.role)) {
    throw new Error("Sem permissão para aceder a dados financeiros.");
  }
}

export function assertManagementAccess(auth: AuthContext): void {
  if (!hasRole(auth.role, ["admin", "workshop_manager"])) {
    throw new Error("Sem permissão para gerir esta área.");
  }
}

const publicTokenBuckets = new Map<string, { count: number; resetAt: number }>();
const PUBLIC_TOKEN_MAX = 60;
const PUBLIC_TOKEN_WINDOW_MS = 5 * 60 * 1000;

function consumePublicTokenRateLimit(key: string): boolean {
  const now = Date.now();
  const bucket = publicTokenBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    if (!bucket && publicTokenBuckets.size >= MAX_RATE_BUCKETS) {
      const oldestKey = publicTokenBuckets.keys().next().value;
      if (oldestKey !== undefined) publicTokenBuckets.delete(oldestKey);
    }
    publicTokenBuckets.set(key, { count: 1, resetAt: now + PUBLIC_TOKEN_WINDOW_MS });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= PUBLIC_TOKEN_MAX;
}

export async function requirePublicToken(
  kind: PublicTokenKind,
  token: string
): Promise<{ organizationId: string }> {
  const ip = (await clientIpFromRequest()) ?? "unknown";
  if (!consumePublicTokenRateLimit(`${kind}:${ip}`)) {
    notFound();
  }
  if (!token || token.length > 120) {
    notFound();
  }
  const db = getDb();
  let organizationId: string | null = null;
  if (kind === "quote") {
    const { rows } = await db.query<{ organization_id: string }>(
      "SELECT organization_id FROM quotes WHERE public_token = $1 LIMIT 1",
      [token]
    );
    organizationId = rows[0]?.organization_id ?? null;
  } else if (kind === "checkin") {
    const { rows } = await db.query<{ organization_id: string }>(
      "SELECT organization_id FROM checkins WHERE token = $1 LIMIT 1",
      [token]
    );
    organizationId = rows[0]?.organization_id ?? null;
  } else if (kind === "delivery") {
    const { rows } = await db.query<{ organization_id: string }>(
      "SELECT organization_id FROM deliveries WHERE token = $1 LIMIT 1",
      [token]
    );
    organizationId = rows[0]?.organization_id ?? null;
  } else if (kind === "warranty") {
    const { rows } = await db.query<{ organization_id: string }>(
      "SELECT organization_id FROM warranties WHERE token = $1 LIMIT 1",
      [token]
    );
    organizationId = rows[0]?.organization_id ?? null;
  } else {
    const { rows } = await db.query<{ organization_id: string }>(
      `SELECT w.organization_id
       FROM qc_inspections q
       JOIN work_orders w ON w.id = q.work_order_id
       WHERE q.certificate_number = $1
       LIMIT 1`,
      [token]
    );
    organizationId = rows[0]?.organization_id ?? null;
  }
  if (!organizationId) {
    notFound();
  }
  return { organizationId };
}

export async function changeOwnPassword(
  currentPassword: string,
  newPassword: string,
  confirmPassword: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await getOptionalAuth();
  if (!auth) {
    return { ok: false, error: "Sessão expirada. Volta a entrar." };
  }
  const policyError = validateNewPassword(currentPassword, newPassword, confirmPassword);
  if (policyError) {
    return { ok: false, error: policyError };
  }

  const client = await getDb().connect();
  let tainted = false;
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.current_profile_id', $1, true)", [
      auth.profileId,
    ]);
    const { rows } = await client.query<{ password_hash: string | null }>(
      "SELECT password_hash FROM profiles WHERE id = $1 LIMIT 1",
      [auth.profileId]
    );
    const stored = rows[0]?.password_hash;
    if (!stored || !(await verifyPassword(currentPassword, stored))) {
      await client.query("ROLLBACK");
      return { ok: false, error: "A password atual não está correta." };
    }

    const hash = await hashPassword(newPassword);
    await client.query(
      `UPDATE profiles
       SET password_hash = $1, must_change_password = FALSE, updated_at = NOW()
       WHERE id = $2`,
      [hash, auth.profileId]
    );

    const store = await cookies();
    const currentToken = store.get(SESSION_COOKIE)?.value;
    if (currentToken) {
      await client.query(
        `UPDATE auth_sessions SET revoked_at = NOW()
         WHERE profile_id = $1 AND revoked_at IS NULL AND token_hash <> $2`,
        [auth.profileId, hashSessionToken(currentToken)]
      );
    } else {
      await client.query(
        "UPDATE auth_sessions SET revoked_at = NOW() WHERE profile_id = $1 AND revoked_at IS NULL",
        [auth.profileId]
      );
    }

    await client.query("COMMIT");
    return { ok: true };
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {
      tainted = true;
    });
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro ao atualizar a password.",
    };
  } finally {
    client.release(tainted);
  }
}

export async function logoutCurrentSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    const tokenHash = hashSessionToken(token);
    const client = await getDb().connect();
    let tainted = false;
    try {
      await client.query("BEGIN");
      await client.query("SELECT set_config('app.session_token_hash', $1, true)", [tokenHash]);
      await client.query(
        "UPDATE auth_sessions SET revoked_at = NOW() WHERE token_hash = $1",
        [tokenHash]
      );
      await client.query("COMMIT");
    } catch {
      await client.query("ROLLBACK").catch(() => {
        tainted = true;
      });
    } finally {
      client.release(tainted);
    }
  }
  store.delete(SESSION_COOKIE);
}

