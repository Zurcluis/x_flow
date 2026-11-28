import { timingSafeEqual } from "node:crypto";

export function secretsMatch(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function authorizeRevalidateRequest(
  request: Request,
  expectedSecret: string | undefined = process.env.XFLOW_SITE_SECRET?.trim(),
): { ok: true } | { ok: false; status: 401 | 503; error: string } {
  if (!expectedSecret) {
    return {
      ok: false,
      status: 503,
      error: "Revalidation secret is not configured.",
    };
  }

  const providedSecret = request.headers.get("x-xflow-site-secret")?.trim() ?? null;
  if (!secretsMatch(providedSecret, expectedSecret)) {
    return {
      ok: false,
      status: 401,
      error: "Unauthorized.",
    };
  }

  return { ok: true };
}
