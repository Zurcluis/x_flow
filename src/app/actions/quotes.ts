"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/server/auth";
import { FINANCIAL_ROLES } from "@/lib/roles";
import {
  approveQuote,
  createQuote,
  deleteQuote,
  emitQuote,
  getQuoteByToken,
  loadDraftQuote,
  quoteErrorMessage,
  registerQuoteDepositPayment,
  rejectQuote,
  updateDraftQuote,
} from "@/server/quotes";
import { normalizePtPhone, parseVehicleText } from "@/domains/leads/rules";
import type { CreateQuoteInput, DraftQuoteData, Quote, QuoteOptionInput } from "@/domains/quotes/types";
import { createCustomer, CustomerValidationError } from "@/server/customers";
import { createVehicle, VehicleValidationError } from "@/server/vehicles";

export type ApproveQuoteResult =
  | { ok: true; workOrderId: string }
  | { ok: false; error: string };

export type CreateQuoteResult =
  | { ok: true; quoteId: string; publicToken: string; quoteNumber: string; status: string }
  | { ok: false; error: string };

export type LoadDraftQuoteResult =
  | { ok: true; draft: DraftQuoteData }
  | { ok: false; error: string };

export type UpdateDraftQuoteResult =
  | { ok: true; quoteId: string; publicToken: string; quoteNumber: string; status: string }
  | { ok: false; error: string };

export async function loadDraftQuoteAction(
  quoteId: string
): Promise<LoadDraftQuoteResult> {
  const auth = await requireRole(FINANCIAL_ROLES);
  try {
    if (!quoteId) {
      return { ok: false, error: "Orçamento não indicado." };
    }
    const draft = await loadDraftQuote(auth.organizationId, quoteId);
    if (!draft) {
      return { ok: false, error: "Rascunho não encontrado ou já enviado." };
    }
    return { ok: true, draft };
  } catch (e) {
    return {
      ok: false,
      error: quoteErrorMessage(e, "Erro ao carregar o rascunho."),
    };
  }
}

export async function updateDraftQuoteAction(
  input: CreateQuoteInput & { quoteId: string }
): Promise<UpdateDraftQuoteResult> {
  const auth = await requireRole(FINANCIAL_ROLES);
  try {
    if (!input.quoteId) {
      return { ok: false, error: "Orçamento não indicado." };
    }
    if (!input.vehicleId || !input.customerId) {
      return { ok: false, error: "Viatura e cliente são obrigatórios." };
    }
    if (!input.options || input.options.length === 0) {
      return { ok: false, error: "O orçamento precisa de pelo menos uma opção." };
    }

    const quote = await updateDraftQuote(
      auth.organizationId,
      input.quoteId,
      input,
      auth.profileId
    );
    revalidatePath("/quotes");
    revalidatePath("/");
    revalidatePath(`/quotes/${quote.id}`);
    return {
      ok: true,
      quoteId: quote.id,
      publicToken: quote.publicToken,
      quoteNumber: quote.quoteNumber,
      status: quote.status,
    };
  } catch (e) {
    return {
      ok: false,
      error: quoteErrorMessage(e, "Erro ao atualizar o rascunho."),
    };
  }
}

export async function createQuoteAction(
  input: CreateQuoteInput
): Promise<CreateQuoteResult> {
  const auth = await requireRole(FINANCIAL_ROLES);
  try {
    if (!input.vehicleId || !input.customerId) {
      return { ok: false, error: "Viatura e cliente são obrigatórios." };
    }
    if (!input.options || input.options.length === 0) {
      return { ok: false, error: "O orçamento precisa de pelo menos uma opção." };
    }

    const quote = await createQuote(auth.organizationId, input, auth.profileId);
    revalidatePath("/quotes");
    revalidatePath("/");
    return {
      ok: true,
      quoteId: quote.id,
      publicToken: quote.publicToken,
      quoteNumber: quote.quoteNumber,
      status: quote.status,
    };
  } catch (e) {
    return {
      ok: false,
      error: quoteErrorMessage(e, "Erro ao emitir o orçamento."),
    };
  }
}

export async function emitQuoteAction(
  quoteId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await requireRole(FINANCIAL_ROLES);
  try {
    if (!quoteId) {
      return { ok: false, error: "Orçamento não indicado." };
    }
    const result = await emitQuote(auth.organizationId, quoteId);
    if (result.ok) {
      revalidatePath("/quotes");
      revalidatePath(`/quotes/${quoteId}`);
    }
    return result;
  } catch (e) {
    return {
      ok: false,
      error: quoteErrorMessage(e, "Erro ao emitir o orçamento."),
    };
  }
}

export async function deleteQuoteAction(
  quoteId: string
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireRole(FINANCIAL_ROLES);
  try {
    if (!quoteId) {
      return { ok: false, error: "Orçamento não indicado." };
    }
    const result = await deleteQuote(auth.organizationId, quoteId);
    if (result.ok) {
      revalidatePath("/quotes");
      revalidatePath("/");
    }
    return result;
  } catch (e) {
    return {
      ok: false,
      error: quoteErrorMessage(e, "Erro ao eliminar o orçamento."),
    };
  }
}

export async function rejectPublicQuoteAction(
  token: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const quote = await getQuoteByToken(token);
    if (!quote) return { ok: false, error: "Orçamento não encontrado." };
    if (quote.status === "approved") {
      return { ok: false, error: "Este orçamento já foi aprovado." };
    }
    if (quote.status !== "sent" && quote.status !== "viewed") {
      return {
        ok: false,
        error: "Só propostas enviadas ou visualizadas podem ser recusadas.",
      };
    }
    const result = await rejectQuote(quote.organizationId, quote.id, {
      requireUnexpired: true,
    });
    if (result.ok) {
      revalidatePath("/quotes");
      revalidatePath(`/quotes/${quote.id}`);
      revalidatePath(`/quotes/public/${token}`);
      revalidatePath(`/portal/${token}`);
    }
    return result;
  } catch (e) {
    return {
      ok: false,
      error: quoteErrorMessage(e, "Erro ao recusar o orçamento."),
    };
  }
}

export async function approveQuoteAction(
  quoteId: string,
  selectedOptionId?: string
): Promise<ApproveQuoteResult> {
  const auth = await requireRole(FINANCIAL_ROLES);
  try {
    const result = await approveQuote(
      auth.organizationId,
      quoteId,
      selectedOptionId,
      auth.name
    );
    if (result.ok) {
      revalidatePath("/quotes");
      revalidatePath("/production");
      revalidatePath(`/quotes/${quoteId}`);
    }
    return result;
  } catch (e) {
    return {
      ok: false,
      error: quoteErrorMessage(e, "Erro ao aprovar o orçamento."),
    };
  }
}

export async function approvePublicQuoteAction(
  token: string,
  selectedOptionId?: string,
  approverName?: string,
  approvalNotes?: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const quote = await getQuoteByToken(token);
    if (!quote) {
      return { ok: false, error: "Orçamento não encontrado ou link expirado." };
    }
    if (quote.status === "approved") {
      return { ok: false, error: "Este orçamento já foi aprovado." };
    }
    if (quote.status !== "sent" && quote.status !== "viewed") {
      return {
        ok: false,
        error: "Só propostas enviadas ou visualizadas podem ser aprovadas.",
      };
    }

    const result = await approveQuote(
      quote.organizationId,
      quote.id,
      selectedOptionId,
      approverName,
      approvalNotes,
      { requireUnexpired: true }
    );
    if (!result.ok) {
      return result;
    }
    revalidatePath("/quotes");
    revalidatePath("/production");
    revalidatePath(`/quotes/${quote.id}`);
    revalidatePath(`/quotes/public/${token}`);
    revalidatePath(`/portal/${token}`);
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: quoteErrorMessage(e, "Erro ao aprovar o orçamento."),
    };
  }
}

export type RegisterQuoteDepositResult =
  | { ok: true; quote: Quote }
  | { ok: false; error: string };

export async function registerQuoteDepositAction(
  quoteId: string,
  input: { amount?: number; paymentMethod?: string }
): Promise<RegisterQuoteDepositResult> {
  const auth = await requireRole(FINANCIAL_ROLES);
  try {
    if (!quoteId) {
      return { ok: false, error: "Orçamento não indicado." };
    }
    const quote = await registerQuoteDepositPayment(
      auth.organizationId,
      quoteId,
      input
    );
    revalidatePath("/quotes");
    revalidatePath(`/quotes/${quoteId}`);
    revalidatePath(`/quotes/public/${quote.publicToken}`);
    revalidatePath(`/portal/${quote.publicToken}`);
    revalidatePath("/finance");
    revalidatePath("/finance/movements");
    return { ok: true, quote };
  } catch (e) {
    return {
      ok: false,
      error: quoteErrorMessage(e, "Erro ao registar o pagamento do sinal."),
    };
  }
}

export async function createStandaloneQuickQuoteAction(input: {
  existingCustomerId?: string;
  existingVehicleId?: string;
  clientName: string;
  contactEmail?: string;
  contactPhone?: string;
  vehicleLabel: string;
  originalColor?: string;
  targetColor?: string;
  serviceHeading: string;
  isLargeJob: boolean;
  notes?: string;
  options: Array<{
    tier: "essential" | "recommended" | "premium";
    name: string;
    description?: string;
    isRecommended?: boolean;
    priceBeforeVat: number;
  }>;
}): Promise<{ ok: true; quote: Quote } | { ok: false; error: string }> {
  const auth = await requireRole(FINANCIAL_ROLES);
  try {
    if (!input.options || input.options.length === 0) {
      return { ok: false, error: "Indica pelo menos uma opção com valor válido." };
    }

    const cleanName = input.clientName.trim();
    if (!cleanName) {
      return { ok: false, error: "Indica o nome do cliente para guardar o orçamento." };
    }

    let customerId = input.existingCustomerId?.trim() || undefined;
    let vehicleId = input.existingVehicleId?.trim() || undefined;

    if (!customerId) {
      const cleanPhone = input.contactPhone?.trim() || undefined;
      const cleanEmail = input.contactEmail?.trim() || undefined;
      if (!cleanPhone && !cleanEmail) {
        return {
          ok: false,
          error:
            "Para criar um cliente novo, indica pelo menos o contacto ou email (ou seleciona uma viatura/cliente já registado).",
        };
      }
      const customer = await createCustomer(auth.organizationId, {
        type: "individual",
        name: cleanName,
        phone: cleanPhone ?? "",
        phoneNormalized: normalizePtPhone(cleanPhone ?? "") || "",
        email: cleanEmail ?? "",
        notes: "Criado via Orçamento PDF rápido",
      });
      customerId = customer.id;
    }

    if (!vehicleId) {
      const parsed = parseVehicleText(input.vehicleLabel);
      const cleanLabel = input.vehicleLabel.trim();
      const make = parsed.make?.trim() || cleanLabel || "Projeto";
      const model = parsed.model?.trim() || cleanLabel || "Personalizado";
      const vehicle = await createVehicle(auth.organizationId, {
        customerId,
        itemType: "object",
        bodyType: "other",
        plateDisplay: "",
        plateNormalized: "",
        make,
        model,
        generationYear: parsed.year ?? new Date().getUTCFullYear(),
        originalColorName: input.originalColor?.trim() || "Por identificar",
        originalColorFamily: "other",
      });
      vehicleId = vehicle.id;
    }

    const mode = input.isLargeJob ? "complete" : "spot";
    const defaultHours = input.isLargeJob ? 16 : 4;
    const serviceTitle = input.targetColor?.trim()
      ? `${input.serviceHeading.trim()} (${input.targetColor.trim()})`
      : input.serviceHeading.trim();

    const quoteOptions: QuoteOptionInput[] = input.options.map((opt, index) => ({
      tier: opt.tier,
      name: opt.name.trim(),
      description: opt.description?.trim() || null,
      isRecommended: opt.isRecommended ?? index === input.options.length - 1,
      kind: "flexible",
      serviceLines: [
        {
          name: serviceTitle,
          description: opt.description?.trim() || null,
          mode,
          hours: defaultHours,
          sortOrder: 0,
        },
      ],
      costLines: [],
      adjustKind: "manual_price",
      manualPriceBeforeVat: Math.round(opt.priceBeforeVat * 100) / 100,
    }));

    const noteParts = [
      input.originalColor?.trim() ? `Cor original: ${input.originalColor.trim()}` : null,
      input.targetColor?.trim() ? `Cor pretendida: ${input.targetColor.trim()}` : null,
      input.notes?.trim() || null,
    ].filter(Boolean);

    const quote = await createQuote(
      auth.organizationId,
      {
        customerId,
        vehicleId,
        intent: "send",
        notes: noteParts.join(" · ") || null,
        options: quoteOptions,
      },
      auth.profileId
    );

    revalidatePath("/quotes");
    revalidatePath("/");
    revalidatePath("/customers");
    revalidatePath("/vehicles");
    return { ok: true, quote };
  } catch (e) {
    if (e instanceof CustomerValidationError || e instanceof VehicleValidationError) {
      return { ok: false, error: e.message };
    }
    return {
      ok: false,
      error: quoteErrorMessage(e, "Erro ao guardar o orçamento."),
    };
  }
}
