import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

const ingestMock = vi.fn(async () => ({
  processed: 1,
  inserted: 1,
  updated: 0,
  skipped: 0,
  errors: [],
}));

vi.mock("@/server/leads/sync", () => ({
  ingestMetaWebhookPayload: ingestMock,
}));

describe("API /api/webhooks/meta-leads", () => {
  const originalVerify = process.env.META_WEBHOOK_VERIFY_TOKEN;
  const originalSecret = process.env.META_APP_SECRET;

  afterEach(() => {
    process.env.META_WEBHOOK_VERIFY_TOKEN = originalVerify;
    process.env.META_APP_SECRET = originalSecret;
    ingestMock.mockClear();
  });

  it("responde ao challenge GET apenas quando hub.verify_token coincide", async () => {
    process.env.META_WEBHOOK_VERIFY_TOKEN = "xflow-verify-token-demo";
    const { GET } = await import("@/app/api/webhooks/meta-leads/route");

    const okRes = await GET(
      new Request(
        "https://xflow.local/api/webhooks/meta-leads?hub.mode=subscribe&hub.verify_token=xflow-verify-token-demo&hub.challenge=123456"
      )
    );
    expect(okRes.status).toBe(200);
    expect(await okRes.text()).toBe("123456");

    const badRes = await GET(
      new Request(
        "https://xflow.local/api/webhooks/meta-leads?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=123456"
      )
    );
    expect(badRes.status).toBe(403);
  });

  it("rejeita POST sem assinatura válida e aceita payload assinado com HMAC SHA-256", async () => {
    process.env.META_APP_SECRET = "meta-secret-demo";
    const { POST } = await import("@/app/api/webhooks/meta-leads/route");

    const body = JSON.stringify({
      object: "page",
      entry: [
        {
          id: "114610198384425",
          changes: [
            {
              field: "leadgen",
              value: { leadgen_id: "999888777", form_id: "1820704309238306" },
            },
          ],
        },
      ],
    });

    const badSigRes = await POST(
      new Request("https://xflow.local/api/webhooks/meta-leads", {
        method: "POST",
        headers: { "x-hub-signature-256": "sha256=" + "0".repeat(64) },
        body,
      })
    );
    expect(badSigRes.status).toBe(401);
    expect(ingestMock).not.toHaveBeenCalled();

    const sig = "sha256=" + createHmac("sha256", "meta-secret-demo").update(body, "utf8").digest("hex");
    const okRes = await POST(
      new Request("https://xflow.local/api/webhooks/meta-leads", {
        method: "POST",
        headers: { "x-hub-signature-256": sig },
        body,
      })
    );
    expect(okRes.status).toBe(200);
    expect(ingestMock).toHaveBeenCalledTimes(1);
  });

  it("permite /api/webhooks/meta-leads e /api/cron/leads-sync sem cookie no proxy, mas protege /leads", async () => {
    const { NextRequest } = await import("next/server");
    const { proxy } = await import("@/proxy");

    const webhookRes = proxy(new NextRequest("https://xflow.local/api/webhooks/meta-leads"));
    expect(webhookRes.status).not.toBe(307);

    const cronRes = proxy(new NextRequest("https://xflow.local/api/cron/leads-sync"));
    expect(cronRes.status).not.toBe(307);

    const leadsPageRes = proxy(new NextRequest("https://xflow.local/leads"));
    expect(leadsPageRes.status).toBe(307);
    expect(leadsPageRes.headers.get("location")).toContain("/login?next=%2Fleads");
  });
});
