import { timingSafeEqual } from "node:crypto";

import { verifyMetaWebhookSignature } from "@/domains/leads/webhook-security";
import { getPrimaryOrganizationId } from "@/server/org";
import { ingestWhatsappWebhook } from "@/server/leads/repository";
import {
  parseWhatsappWebhookPayload,
  type WhatsappWebhookPayload,
} from "@/server/leads/whatsapp-cloud";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(body: unknown, status: number) {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

function tokensMatch(provided: string | null, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  const expectedToken =
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim() ||
    process.env.META_WEBHOOK_VERIFY_TOKEN?.trim();
  if (!expectedToken) {
    return json(
      { ok: false, error: "META_WEBHOOK_VERIFY_TOKEN não configurado." },
      503
    );
  }

  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge") ?? "";

  if (mode === "subscribe" && tokensMatch(token, expectedToken)) {
    return new Response(challenge, {
      status: 200,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store",
      },
    });
  }

  return json({ ok: false, error: "Verificação falhou." }, 403);
}

export async function POST(request: Request) {
  const appSecret = process.env.META_APP_SECRET?.trim();
  if (!appSecret) {
    return json({ ok: false, error: "META_APP_SECRET não configurado." }, 503);
  }

  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, "utf8") > 250_000) {
    return json({ ok: false, error: "Payload demasiado grande." }, 413);
  }

  const signature = request.headers.get("x-hub-signature-256");
  if (!verifyMetaWebhookSignature(rawBody, signature, appSecret)) {
    return json({ ok: false, error: "Assinatura inválida." }, 401);
  }

  let payload: WhatsappWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as WhatsappWebhookPayload;
  } catch {
    return json({ ok: false, error: "JSON inválido." }, 400);
  }

  try {
    const organizationId = await getPrimaryOrganizationId();
    const parsed = parseWhatsappWebhookPayload(payload);
    const result = await ingestWhatsappWebhook(organizationId, parsed);
    return json({ ok: true, ...result }, 200);
  } catch (error) {
    console.error(
      "[webhooks/whatsapp] erro:",
      error instanceof Error ? error.message : "erro desconhecido"
    );
    return json({ ok: false, error: "Erro interno ao processar webhook." }, 500);
  }
}
