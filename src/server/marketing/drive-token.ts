import { createHmac, timingSafeEqual } from "node:crypto";

export type BackupTokenPayload =
  | { kind: "media"; orgId: string; postId: string; index: number }
  | { kind: "manifest"; orgId: string; postId: string };

function getSecret(): string {
  const value =
    process.env.MARKETING_BACKUP_SECRET?.trim() ||
    process.env.XFLOW_SITE_SECRET?.trim() ||
    process.env.COMPOSIO_API_KEY?.trim();
  if (!value) {
    throw new Error(
      "Segredo de backup não configurado (MARKETING_BACKUP_SECRET ou XFLOW_SITE_SECRET)."
    );
  }
  return value;
}

function signBody(body: string): string {
  return createHmac("sha256", getSecret()).update(body).digest("base64url");
}

export function signBackupToken(payload: BackupTokenPayload): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${body}.${signBody(body)}`;
}

function isPayload(value: unknown): value is BackupTokenPayload {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.orgId !== "string" || typeof candidate.postId !== "string") return false;
  if (candidate.kind === "media") {
    return Number.isInteger(candidate.index) && (candidate.index as number) >= 0;
  }
  return candidate.kind === "manifest";
}

export function verifyBackupToken(token: string): BackupTokenPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, signature] = parts;
  if (!body || !signature) return null;

  let expected: string;
  try {
    expected = signBody(body);
  } catch {
    return null;
  }

  const provided = Buffer.from(signature);
  const wanted = Buffer.from(expected);
  if (provided.length !== wanted.length || !timingSafeEqual(provided, wanted)) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }

  return isPayload(parsed) ? parsed : null;
}
