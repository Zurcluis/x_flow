import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  buildEmailLeadReply,
  buildWhatsAppLeadReplyMessage,
  buildWhatsAppLeadReplyUrl,
  resolveDefaultWhatsAppTemplate,
  computeLeadPriorityScore,
  formatWhatsAppDigits,
  getNonWorkingDayLabel,
  isLeadSlaOverdue,
  normalizeMetaFieldData,
  normalizePtPhone,
  parseVehicleText,
} from "@/domains/leads/rules";
import { verifyMetaWebhookSignature } from "@/domains/leads/webhook-security";
import { hasCommercialLeadIntent } from "@/server/leads/inbox-bridge";

describe("leads/rules", () => {
  it("normaliza telefones PT e gera número WhatsApp válido", () => {
    expect(normalizePtPhone("+351 912 345 678")).toBe("912345678");
    expect(normalizePtPhone("00351912345678")).toBe("912345678");
    expect(formatWhatsAppDigits("912 345 678")).toBe("351912345678");
    expect(formatWhatsAppDigits("+351 912 345 678")).toBe("351912345678");
    expect(formatWhatsAppDigits("abc")).toBeNull();
  });

  it("extrai marca, modelo e ano de texto livre real de viaturas", () => {
    expect(parseVehicleText("Porsche macan 2016")).toEqual({
      make: "Porsche",
      model: "macan",
      year: 2016,
    });

    expect(parseVehicleText("Mercedes A45 de 10/2015")).toEqual({
      make: "Mercedes-Benz",
      model: "A45",
      year: 2015,
    });

    expect(parseVehicleText("Leap motor B10 de 2026")).toEqual({
      make: "Leapmotor",
      model: "B10",
      year: 2026,
    });

    expect(parseVehicleText("BMW 2014f31")).toEqual({
      make: "BMW",
      model: "f31",
      year: 2014,
    });
  });

  it("normaliza field_data do Meta Lead Ads sem guardar PII em qualificationAnswers", () => {
    const normalized = normalizeMetaFieldData([
      { name: "full_name", values: ["Cliente Demo"] },
      { name: "email", values: ["CLIENTE@EXAMPLE.COM "] },
      { name: "phone_number", values: ["+351 910 000 000"] },
      { name: "veiculo", values: ["Audi A6 C6 de 2006"] },
      { name: "servico", values: ["car_wrap"] },
      { name: "prazo", values: ["1_3_meses"] },
    ]);

    expect(normalized.contactName).toBe("Cliente Demo");
    expect(normalized.contactEmail).toBe("cliente@example.com");
    expect(normalized.phoneNormalized).toBe("910000000");
    expect(normalized.vehicleMake).toBe("Audi");
    expect(normalized.vehicleYear).toBe(2006);
    expect(normalized.serviceRequested).toBe("car_wrap");
    expect(normalized.urgencyWindow).toBe("1_3_meses");
    expect(normalized.qualificationAnswers).toEqual({
      veiculo: "Audi A6 C6 de 2006",
      servico: "car_wrap",
      prazo: "1_3_meses",
    });
  });

  it("calcula prioridade determinística consoante urgência, serviço e telemóvel", () => {
    const urgent = computeLeadPriorityScore({
      urgencyWindow: "este_mes",
      serviceRequested: "color_ppf",
      hasPhone: true,
      vehicleText: "Porsche GT3 2024",
    });
    const slow = computeLeadPriorityScore({
      urgencyWindow: "avaliar",
      serviceRequested: "advice",
      hasPhone: false,
      vehicleText: "",
    });
    expect(urgent).toBe(100);
    expect(slow).toBe(36);
  });

  it("valida assinatura HMAC-SHA256 dos webhooks da Meta em tempo constante", () => {
    const body = JSON.stringify({ object: "page", entry: [{ id: "114610198384425" }] });
    const secret = "test_secret_123";
    const sig = "sha256=" + createHmac("sha256", secret).update(body, "utf8").digest("hex");

    expect(verifyMetaWebhookSignature(body, sig, secret)).toBe(true);
    expect(verifyMetaWebhookSignature(body + " ", sig, secret)).toBe(false);
    expect(verifyMetaWebhookSignature(body, "sha256=deadbeef", secret)).toBe(false);
    expect(verifyMetaWebhookSignature(body, sig, "")).toBe(false);
  });

  it("gera link WhatsApp em pt-PT formal, sem nome, com saudação pela hora e pedido de cor/fotos", () => {
    const url = buildWhatsAppLeadReplyUrl({
      phone: "910000000",
      contactName: "Tiago Silva",
      vehicleText: "Porsche Macan 2016",
      serviceRequested: "car_wrap",
      now: new Date("2026-12-11T10:30:00.000Z"),
    });

    expect(url).toContain("https://wa.me/351910000000?text=");
    const decoded = decodeURIComponent((url ?? "").split("?text=")[1]);
    expect(decoded).toContain("Olá, bom dia, daqui é a equipa da X-Motion em Barcelos.");
    expect(decoded).not.toContain("Tiago");
    expect(decoded).toContain("Car Wrap");
    expect(decoded).toContain("para o seu Porsche Macan 2016");
    expect(decoded).toContain("que cor ou acabamento procura");
    expect(decoded).toContain("fotos da viatura");
    expect(decoded.toLowerCase()).not.toContain("atelier");

    const urlWithColor = buildWhatsAppLeadReplyUrl({
      phone: "910000000",
      contactName: "Gonçalo",
      vehicleText: "smart fortwo",
      serviceRequested: "details",
      qualificationAnswers: { cor_acabamento: "preto" },
      now: new Date("2026-12-11T15:00:00.000Z"),
    });
    const decodedWithColor = decodeURIComponent((urlWithColor ?? "").split("?text=")[1]);
    expect(decodedWithColor).toBe(
      "Olá, boa tarde, daqui é a equipa da X-Motion em Barcelos. Recebemos o seu pedido sobre Detalhes & Óticas para o seu smart fortwo. Para prepararmos um orçamento em preto, pode enviar umas fotos da viatura?"
    );

    expect(resolveDefaultWhatsAppTemplate("new")).toBe("initial");
    expect(resolveDefaultWhatsAppTemplate("contacted")).toBe("followup_photos");
    expect(resolveDefaultWhatsAppTemplate("quoted")).toBe("followup_quote");

    const followupPhotos = buildWhatsAppLeadReplyMessage({
      contactName: "Tiago",
      vehicleText: "BMW M3",
      template: "followup_photos",
      now: new Date("2026-12-14T10:00:00.000Z"),
    });
    expect(followupPhotos).toBe(
      "Olá, bom dia, daqui é a equipa da X-Motion em Barcelos. Como não chegámos a receber as fotos do seu BMW M3, ficámos só a confirmar se ainda procura orçamento ou se prefere ver mais tarde."
    );

    const followupQuote = buildWhatsAppLeadReplyMessage({
      contactName: "Pedro",
      vehicleText: "BMW 120d",
      template: "followup_quote",
      now: new Date("2026-12-14T15:00:00.000Z"),
    });
    expect(followupQuote).toBe(
      "Olá, boa tarde, daqui é a equipa da X-Motion em Barcelos. Só para confirmar se recebeu bem o orçamento para o seu BMW 120d e se ficou com alguma dúvida sobre o material, prazos ou disponibilidade."
    );
  });

  it("deteta intenção comercial em mensagens de Instagram DM / Email", () => {
    expect(hasCommercialLeadIntent("Boa tarde, quanto fica PPF num Porsche Macan?")).toBe(true);
    expect(hasCommercialLeadIntent("Queria orçamento para Car Wrap completo")).toBe(true);
    expect(hasCommercialLeadIntent("🔥🔥 top")).toBe(false);
    expect(hasCommercialLeadIntent("Fatura de fornecedor em anexo")).toBe(false);
  });

  it("ignora domingos e feriados portugueses no cálculo de SLA de 2h", () => {
    // 2026-12-06 é domingo; 2026-12-07 é segunda-feira; 2026-12-08 é feriado (Imaculada Conceição)
    expect(
      isLeadSlaOverdue("2026-12-06T10:00:00.000Z", new Date("2026-12-06T18:00:00.000Z"))
    ).toBe(false);

    expect(
      isLeadSlaOverdue("2026-12-08T08:00:00.000Z", new Date("2026-12-08T15:00:00.000Z"))
    ).toBe(false);

    expect(
      isLeadSlaOverdue("2026-12-07T09:00:00.000Z", new Date("2026-12-07T12:00:00.000Z"))
    ).toBe(true);

    expect(getNonWorkingDayLabel(new Date("2026-12-08T12:00:00.000Z"))).toContain(
      "Imaculada Conceição"
    );
  });

  it("prepara email alternativo para leads sem contacto no WhatsApp", () => {
    const withColor = buildEmailLeadReply({
      email: "goncalo@example.test",
      contactName: "Gonçalo",
      vehicleText: "BMW Ix3 2023",
      serviceRequested: "ppf",
      qualificationAnswers: { cor_acabamento: "Transparente" },
    });
    expect(withColor.subject).toBe("X-Motion Barcelos — Orçamento PPF BMW Ix3 2023");
    expect(withColor.body).toContain("Tentámos contactar por WhatsApp");
    expect(withColor.body).toContain("em Transparente");
    expect(withColor.body).toContain("fotos da viatura");
    expect(withColor.mailtoUrl).toContain("mailto:goncalo@example.test?subject=");
    expect(withColor.gmailUrl).toContain("https://mail.google.com/mail/?");
    expect(withColor.gmailUrl).toContain("authuser=xmotionwrap%40gmail.com");
    expect(withColor.gmailUrl).toContain("to=goncalo%40example.test");

    const withoutColor = buildEmailLeadReply({
      email: "tiago@example.test",
      contactName: "Tiago",
      vehicleText: "Porsche Macan 2016",
      serviceRequested: "car_wrap",
    });
    expect(withoutColor.body).toContain("que cor ou acabamento procura");
  });
});
