import { describe, expect, it } from "vitest";
import { makeLeadReference } from "@/domains/leads/rules";
import { parseWhatsappWebhookPayload } from "@/server/leads/whatsapp-cloud";

describe("whatsapp-cloud", () => {
  it("gera referência WAPP-YYYY-... para leads vindas do WhatsApp", () => {
    const ref = makeLeadReference("whatsapp", "wamid.HBgLMzUxOTEwMDAwMDAw");
    expect(ref).toMatch(/^WAPP-\d{4}-[A-Z0-9]{6,8}$/);
  });

  it("extrai mensagens recebidas e atualizações de estado do webhook da Meta", () => {
    const parsed = parseWhatsappWebhookPayload({
      object: "whatsapp_business_account",
      entry: [
        {
          id: "1433715145616546",
          changes: [
            {
              field: "messages",
              value: {
                messaging_product: "whatsapp",
                metadata: {
                  display_phone_number: "351937360653",
                  phone_number_id: "1457893044076296",
                },
                contacts: [
                  {
                    wa_id: "351910000000",
                    profile: { name: "Tiago Silva" },
                  },
                ],
                messages: [
                  {
                    id: "wamid.INBOUND1",
                    from: "351910000000",
                    timestamp: "1797183600",
                    type: "text",
                    text: { body: "Olá, queria saber o preço de PPF para Porsche 911" },
                  },
                  {
                    id: "wamid.INBOUND2",
                    from: "351910000000",
                    timestamp: "1797183660",
                    type: "image",
                    image: { caption: "Foto da frente" },
                  },
                ],
                statuses: [
                  {
                    id: "wamid.OUTBOUND1",
                    status: "delivered",
                    timestamp: "1797183700",
                  },
                  {
                    id: "wamid.OUTBOUND2",
                    status: "failed",
                    timestamp: "1797183710",
                    errors: [{ code: 131047, message: "Re-engagement message" }],
                  },
                ],
              },
            },
          ],
        },
      ],
    });

    expect(parsed.inboundMessages).toHaveLength(2);
    expect(parsed.inboundMessages[0]).toMatchObject({
      waMessageId: "wamid.INBOUND1",
      phoneNumberId: "1457893044076296",
      fromPhone: "351910000000",
      contactName: "Tiago Silva",
      messageType: "text",
      body: "Olá, queria saber o preço de PPF para Porsche 911",
    });
    expect(parsed.inboundMessages[1].body).toBe("Foto da frente");

    expect(parsed.statusUpdates).toHaveLength(2);
    expect(parsed.statusUpdates[0]).toMatchObject({
      waMessageId: "wamid.OUTBOUND1",
      status: "delivered",
    });
    expect(parsed.statusUpdates[1]).toMatchObject({
      waMessageId: "wamid.OUTBOUND2",
      status: "failed",
      errorMessage: "Re-engagement message",
    });
  });
});
