import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  normalizeMetaPixelId,
  parseTrackingConsent,
  TRACKING_CONSENT_STORAGE_KEY,
  trackMetaLead,
} from "../src/lib/meta-pixel";

function createMockWindow(consent: string | null, initializedPixelId?: string) {
  const calls: unknown[][] = [];
  const storage = new Map<string, string>();
  if (consent !== null) {
    storage.set(TRACKING_CONSENT_STORAGE_KEY, consent);
  }

  const fbq = ((...args: unknown[]) => {
    calls.push(args);
  }) as unknown as Window["fbq"];

  const win = {
    fbq,
    __xmotionMetaPixelId: initializedPixelId,
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
    } as Storage,
  };

  return { win, calls };
}

describe("Meta Pixel helpers", () => {
  it("accepts valid 10-20 digit numeric pixel IDs and rejects invalid values", () => {
    assert.equal(normalizeMetaPixelId("123456789012345"), "123456789012345");
    assert.equal(normalizeMetaPixelId("  9876543210123456 "), "9876543210123456");
    assert.equal(normalizeMetaPixelId(""), null);
    assert.equal(normalizeMetaPixelId("12345"), null);
    assert.equal(normalizeMetaPixelId("1234567890abc"), null);
    assert.equal(normalizeMetaPixelId("'; alert(1);//"), null);
  });

  it("parses consent strictly", () => {
    assert.equal(parseTrackingConsent("granted"), "granted");
    assert.equal(parseTrackingConsent("denied"), "denied");
    assert.equal(parseTrackingConsent("other"), null);
    assert.equal(parseTrackingConsent(null), null);
  });

  it("does not fire Lead when consent is missing or denied", () => {
    const missing = createMockWindow(null, "123456789012345");
    assert.equal(trackMetaLead({ service: "PPF", reference: "ORC-2026-ABC123" }, missing.win), false);
    assert.equal(missing.calls.length, 0);

    const denied = createMockWindow("denied", "123456789012345");
    assert.equal(trackMetaLead({ service: "PPF", reference: "ORC-2026-ABC123" }, denied.win), false);
    assert.equal(denied.calls.length, 0);
  });

  it("fires Lead with eventID deduplication metadata when consent is granted", () => {
    const { win, calls } = createMockWindow("granted", "123456789012345");
    const fired = trackMetaLead(
      { service: "Color PPF", coverage: "Integral", reference: "ORC-2026-XYZ999" },
      win,
    );

    assert.equal(fired, true);
    assert.deepEqual(calls, [
      [
        "track",
        "Lead",
        { content_name: "Color PPF", content_category: "Integral" },
        { eventID: "ORC-2026-XYZ999" },
      ],
    ]);
  });
});
