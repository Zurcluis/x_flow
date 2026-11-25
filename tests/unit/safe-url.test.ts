import { describe, expect, it } from "vitest";
import { sanitizeHttpUrl } from "@/lib/safe-url";

describe("sanitizeHttpUrl", () => {
  it("allows valid https and http URLs", () => {
    expect(sanitizeHttpUrl("https://g.page/r/example/review")).toBe(
      "https://g.page/r/example/review"
    );
    expect(sanitizeHttpUrl("http://example.com/path")).toBe("http://example.com/path");
  });

  it("rejects javascript:, data:, and invalid URLs", () => {
    expect(sanitizeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeHttpUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(sanitizeHttpUrl("not a url")).toBeNull();
  });

  it("enforces httpsOnly when requested", () => {
    expect(sanitizeHttpUrl("http://example.com", { httpsOnly: true })).toBeNull();
    expect(sanitizeHttpUrl("https://example.com", { httpsOnly: true })).toBe(
      "https://example.com/"
    );
  });
});
