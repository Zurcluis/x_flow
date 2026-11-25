import type { PoolClient } from "pg";

interface RateLimitOptions {
  organizationId: string;
  bucket: string;
  maxAttempts: number;
  windowMinutes: number;
}

export interface TurnstileResult {
  ok: boolean;
  skipped?: boolean;
  error?: string;
}

/**
 * Extracts the most trustworthy client IP available behind Vercel / Cloudflare / reverse proxies.
 */
export function extractClientIp(headerGetter: { get(name: string): string | null }): string {
  const vercelIp = headerGetter.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercelIp) return vercelIp;

  const cfIp = headerGetter.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;

  const realIp = headerGetter.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const forwarded = headerGetter.get("x-forwarded-for")
    ?.split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (forwarded && forwarded.length > 0) {
    return forwarded[forwarded.length - 1];
  }

  return "unknown";
}

/**
 * Verifies a Cloudflare Turnstile token when TURNSTILE_SECRET_KEY is configured.
 * If TURNSTILE_SECRET_KEY is not set, skips verification gracefully.
 */
export async function verifyTurnstileIfConfigured(
  token: string | undefined | null,
  remoteIp?: string
): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    return { ok: true, skipped: true };
  }

  const cleanToken = typeof token === "string" ? token.trim() : "";
  if (!cleanToken) {
    return { ok: false, error: "Verificação anti-bot em falta. Recarrega a página e tenta novamente." };
  }

  try {
    const body = new URLSearchParams({
      secret,
      response: cleanToken,
    });
    if (remoteIp && remoteIp !== "unknown") {
      body.set("remoteip", remoteIp);
    }

    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return { ok: false, error: "Não foi possível validar a verificação anti-bot." };
    }

    const data = (await res.json()) as { success?: boolean };
    if (!data.success) {
      return { ok: false, error: "Verificação anti-bot inválida. Tenta novamente." };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Erro na verificação anti-bot. Tenta novamente." };
  }
}

/**
 * Persistent PostgreSQL rate-limit counter using api_rate_limits.
 * Returns true if the request is allowed, false if the limit was exceeded.
 */
export async function consumeDbRateLimit(
  client: PoolClient,
  options: RateLimitOptions
): Promise<boolean> {
  const { organizationId, bucket, maxAttempts, windowMinutes } = options;
  const { rows } = await client.query<{ count: number }>(
    `INSERT INTO api_rate_limits (organization_id, bucket, window_start, count, updated_at)
     VALUES ($1, $2, NOW(), 1, NOW())
     ON CONFLICT (organization_id, bucket) DO UPDATE SET
       count = CASE
         WHEN api_rate_limits.window_start <= NOW() - ($3::int * INTERVAL '1 minute') THEN 1
         ELSE api_rate_limits.count + 1
       END,
       window_start = CASE
         WHEN api_rate_limits.window_start <= NOW() - ($3::int * INTERVAL '1 minute') THEN NOW()
         ELSE api_rate_limits.window_start
       END,
       updated_at = NOW()
     RETURNING count`,
    [organizationId, bucket, windowMinutes]
  );

  return (rows[0]?.count ?? 0) <= maxAttempts;
}
