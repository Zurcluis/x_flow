import { describe, expect, it } from "vitest";
import { generatePublicToken, generateQcCertificateNumber } from "@/lib/tokens";

describe("public capability tokens", () => {
  it("generates 192-bit URL-safe tokens with prefix", () => {
    const t1 = generatePublicToken("wty");
    const t2 = generatePublicToken("wty");
    expect(t1).toMatch(/^wty_[A-Za-z0-9_-]{32}$/);
    expect(t1).not.toBe(t2);
  });

  it("generates 128-bit QC certificate numbers without leaking workOrderId", () => {
    const c1 = generateQcCertificateNumber(2026);
    const c2 = generateQcCertificateNumber(2026);
    expect(c1).toMatch(/^QC-2026-[0-9A-F]{32}$/);
    expect(c1).not.toBe(c2);
  });
});
