import { afterEach, describe, expect, it, vi } from "vitest";
import {
  extractClientIp,
  verifyTurnstileIfConfigured,
} from "@/server/security/anti-bot";

describe("anti-bot helpers", () => {
  const originalSecret = process.env.TURNSTILE_SECRET_KEY;

  afterEach(() => {
    if (originalSecret === undefined) {
      delete process.env.TURNSTILE_SECRET_KEY;
    } else {
      process.env.TURNSTILE_SECRET_KEY = originalSecret;
    }
    vi.restoreAllMocks();
  });

  it("prefers platform-trusted IP headers over x-forwarded-for", () => {
    const h = new Headers({
      "x-forwarded-for": "1.1.1.1, 2.2.2.2",
      "x-vercel-forwarded-for": "198.51.100.42",
    });
    expect(extractClientIp(h)).toBe("198.51.100.42");
  });

  it("uses rightmost x-forwarded-for hop when no platform header exists", () => {
    const h = new Headers({
      "x-forwarded-for": "spoofed.ip, 203.0.113.9",
    });
    expect(extractClientIp(h)).toBe("203.0.113.9");
  });

  it("skips Turnstile verification when TURNSTILE_SECRET_KEY is unset", async () => {
    delete process.env.TURNSTILE_SECRET_KEY;
    const result = await verifyTurnstileIfConfigured(undefined);
    expect(result).toEqual({ ok: true, skipped: true });
  });

  it("rejects missing token when TURNSTILE_SECRET_KEY is configured", async () => {
    process.env.TURNSTILE_SECRET_KEY = "test-secret";
    const result = await verifyTurnstileIfConfigured("");
    expect(result.ok).toBe(false);
  });

  it("validates token against Cloudflare siteverify when configured", async () => {
    process.env.TURNSTILE_SECRET_KEY = "test-secret";
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true }), { status: 200 })
      );

    const result = await verifyTurnstileIfConfigured("valid-token", "203.0.113.9");
    expect(result).toEqual({ ok: true });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
