import { formatWhatsAppDigits } from "@/domains/leads/rules";
import type {
  WhatsappCloudConfigStatus,
  WhatsappMessageStatus,
} from "@/domains/leads/types";

export interface WhatsappCloudServerConfig extends WhatsappCloudConfigStatus {
  accessToken?: string;
}

export function getWhatsappCloudConfig(): WhatsappCloudServerConfig {
  const accessToken =
    process.env.WHATSAPP_ACCESS_TOKEN?.trim() ||
    process.env.META_WHATSAPP_ACCESS_TOKEN?.trim() ||
    undefined;
  const phoneNumberId =
    process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() ||
    process.env.META_WHATSAPP_PHONE_NUMBER_ID?.trim() ||
    undefined;
  const wabaId =
    process.env.WHATSAPP_WABA_ID?.trim() ||
    process.env.META_WHATSAPP_WABA_ID?.trim() ||
    "1433715145616546";
  const displayPhoneNumber =
    process.env.WHATSAPP_DISPLAY_NUMBER?.trim() || "+351 937 360 653";

  return {
    configured: Boolean(accessToken && phoneNumberId),
    accessToken,
    phoneNumberId,
    wabaId,
    displayPhoneNumber,
  };
}

export function getPublicWhatsappCloudStatus(): WhatsappCloudConfigStatus {
  const cfg = getWhatsappCloudConfig();
  return {
    configured: cfg.configured,
    phoneNumberId: cfg.phoneNumberId,
    wabaId: cfg.wabaId,
    displayPhoneNumber: cfg.displayPhoneNumber,
  };
}

export interface SendWhatsappCloudResult {
  ok: boolean;
  waMessageId?: string;
  toDigits?: string;
  error?: string;
  requiresTemplate?: boolean;
}

export async function sendWhatsappCloudTextMessage(input: {
  toPhone: string;
  body: string;
  replyToWamid?: string | null;
}): Promise<SendWhatsappCloudResult> {
  const cfg = getWhatsappCloudConfig();
  if (!cfg.configured || !cfg.accessToken || !cfg.phoneNumberId) {
    return {
      ok: false,
      error:
        "WhatsApp Cloud API ainda não configurada (falta WHATSAPP_ACCESS_TOKEN e WHATSAPP_PHONE_NUMBER_ID verificado).",
    };
  }

  const toDigits = formatWhatsAppDigits(input.toPhone);
  if (!toDigits) {
    return { ok: false, error: "Número de telemóvel inválido para WhatsApp." };
  }

  const cleanBody = input.body.trim();
  if (!cleanBody) {
    return { ok: false, error: "A mensagem não pode estar vazia." };
  }

  const payload: Record<string, unknown> = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: toDigits,
    type: "text",
    text: {
      preview_url: false,
      body: cleanBody.slice(0, 4096),
    },
  };

  if (input.replyToWamid?.trim()) {
    payload.context = { message_id: input.replyToWamid.trim() };
  }

  const res = await fetch(
    `https://graph.facebook.com/v21.0/${encodeURIComponent(cfg.phoneNumberId)}/messages`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${cfg.accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
    }
  );

  const data = (await res.json().catch(() => ({}))) as {
    messages?: Array<{ id?: string }>;
    error?: { code?: number; message?: string; error_data?: { details?: string } };
  };

  if (!res.ok) {
    const code = data.error?.code;
    const requiresTemplate = code === 131047 || code === 131026;
    const message =
      code === 131047
        ? "Janela de 24h expirada: a Meta exige um modelo (template) aprovado para iniciar conversa fora das 24h. Podes usar o botão 'Abrir WhatsApp (App)' como alternativa."
        : data.error?.error_data?.details ||
          data.error?.message ||
          `Erro WhatsApp Cloud API (${res.status}).`;
    return { ok: false, toDigits, error: message, requiresTemplate };
  }

  return {
    ok: true,
    waMessageId: data.messages?.[0]?.id,
    toDigits,
  };
}

export interface ParsedWhatsappInboundMessage {
  waMessageId: string;
  phoneNumberId?: string;
  fromPhone: string;
  contactName?: string;
  messageType: string;
  body: string;
  timestampIso: string;
  raw: Record<string, unknown>;
}

export interface ParsedWhatsappStatusUpdate {
  waMessageId: string;
  status: WhatsappMessageStatus;
  timestampIso: string;
  errorMessage?: string;
}

export interface ParsedWhatsappWebhook {
  inboundMessages: ParsedWhatsappInboundMessage[];
  statusUpdates: ParsedWhatsappStatusUpdate[];
}

export interface WhatsappWebhookPayload {
  object?: string;
  entry?: Array<{
    id?: string;
    changes?: Array<{
      field?: string;
      value?: {
        messaging_product?: string;
        metadata?: {
          display_phone_number?: string;
          phone_number_id?: string;
        };
        contacts?: Array<{
          wa_id?: string;
          profile?: { name?: string };
        }>;
        messages?: Array<{
          id?: string;
          from?: string;
          timestamp?: string;
          type?: string;
          text?: { body?: string };
          button?: { text?: string };
          interactive?: {
            button_reply?: { title?: string };
            list_reply?: { title?: string };
          };
          image?: { caption?: string };
          video?: { caption?: string };
          document?: { filename?: string; caption?: string };
        }>;
        statuses?: Array<{
          id?: string;
          status?: string;
          timestamp?: string;
          errors?: Array<{ code?: number; title?: string; message?: string }>;
        }>;
      };
    }>;
  }>;
}

function unixSecondsToIso(sec?: string): string {
  const n = sec ? Number.parseInt(sec, 10) : Number.NaN;
  if (Number.isFinite(n) && n > 0) {
    return new Date(n * 1000).toISOString();
  }
  return new Date().toISOString();
}

function mapWhatsappStatus(raw?: string): WhatsappMessageStatus | null {
  if (raw === "sent" || raw === "delivered" || raw === "read" || raw === "failed") {
    return raw;
  }
  return null;
}

export function parseWhatsappWebhookPayload(
  payload: WhatsappWebhookPayload
): ParsedWhatsappWebhook {
  const inboundMessages: ParsedWhatsappInboundMessage[] = [];
  const statusUpdates: ParsedWhatsappStatusUpdate[] = [];

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      if (!value) continue;

      const phoneNumberId = value.metadata?.phone_number_id;
      const contactByWaId = new Map<string, string>();
      for (const c of value.contacts ?? []) {
        if (c.wa_id && c.profile?.name) {
          contactByWaId.set(c.wa_id, c.profile.name.trim());
        }
      }

      for (const msg of value.messages ?? []) {
        if (!msg.id || !msg.from) continue;
        const msgType = msg.type || "text";
        const body =
          msg.text?.body?.trim() ||
          msg.button?.text?.trim() ||
          msg.interactive?.button_reply?.title?.trim() ||
          msg.interactive?.list_reply?.title?.trim() ||
          msg.image?.caption?.trim() ||
          msg.video?.caption?.trim() ||
          msg.document?.caption?.trim() ||
          (msgType === "image"
            ? "[Imagem recebida no WhatsApp]"
            : msgType === "video"
            ? "[Vídeo recebido no WhatsApp]"
            : msgType === "audio"
            ? "[Áudio recebido no WhatsApp]"
            : msgType === "document"
            ? `[Documento: ${msg.document?.filename ?? "ficheiro"}]`
            : `[Mensagem ${msgType}]`);

        inboundMessages.push({
          waMessageId: msg.id,
          phoneNumberId,
          fromPhone: msg.from,
          contactName: contactByWaId.get(msg.from),
          messageType: msgType,
          body,
          timestampIso: unixSecondsToIso(msg.timestamp),
          raw: msg as unknown as Record<string, unknown>,
        });
      }

      for (const st of value.statuses ?? []) {
        if (!st.id) continue;
        const mapped = mapWhatsappStatus(st.status);
        if (!mapped) continue;
        const err = st.errors?.[0];
        statusUpdates.push({
          waMessageId: st.id,
          status: mapped,
          timestampIso: unixSecondsToIso(st.timestamp),
          errorMessage: err ? err.message || err.title : undefined,
        });
      }
    }
  }

  return { inboundMessages, statusUpdates };
}
