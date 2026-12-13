"use server";

import { revalidatePath } from "next/cache";

import { MANAGEMENT_ROLES } from "@/lib/roles";
import type { BodyType } from "@/domains/vehicles/types";
import type {
  LeadActivityItem,
  LeadItem,
  LeadQuoteSummary,
  LeadSourceItem,
  LeadStatus,
  LeadSummaryMetrics,
  LeadSyncReport,
  LeadUrgencyWindow,
  LeadWhatsappMessageItem,
} from "@/domains/leads/types";
import { requireRole } from "@/server/auth";
import {
  convertLeadToCustomerAndVehicle,
  createManualLead,
  LeadValidationError,
  linkLeadToQuote,
  listLeadActivities,
  listLeadWhatsappMessages,
  listLeadsOverview,
  logLeadEmailOpened,
  logLeadWhatsappOpened,
  recordOutboundLeadWhatsappMessage,
  updateLeadStatusAndNotes,
  upsertLeadSource,
} from "@/server/leads/repository";
import {
  getWhatsappCloudConfig,
  sendWhatsappCloudTextMessage,
} from "@/server/leads/whatsapp-cloud";
import { syncOrganizationMetaLeads } from "@/server/leads/sync";
import { syncQualifiedInboxLeads } from "@/server/leads/inbox-bridge";
import { createQuote, QuoteError } from "@/server/quotes";
import { parseVehicleText } from "@/domains/leads/rules";
import type { QuoteOptionInput } from "@/domains/quotes/types";

export async function syncMetaLeadsAction(): Promise<{
  ok: boolean;
  report?: LeadSyncReport;
  leads?: LeadItem[];
  sources?: LeadSourceItem[];
  summary?: LeadSummaryMetrics;
  recentQuotes?: LeadQuoteSummary[];
  error?: string;
}> {
  try {
    const auth = await requireRole(MANAGEMENT_ROLES);
    const [report] = await Promise.all([
      syncOrganizationMetaLeads(auth.organizationId),
      syncQualifiedInboxLeads(auth.organizationId).catch(() => ({ checked: 0, inserted: 0 })),
    ]);
    const overview = await listLeadsOverview(auth.organizationId, { limit: 200 });
    revalidatePath("/leads");
    return {
      ok: true,
      report,
      leads: overview.leads,
      sources: overview.sources,
      summary: overview.summary,
      recentQuotes: overview.recentQuotes,
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Erro ao sincronizar leads Meta.",
    };
  }
}

export async function addMetaFormSourceAction(input: {
  formId: string;
  displayName: string;
}): Promise<{ ok: boolean; source?: LeadSourceItem; error?: string }> {
  try {
    const auth = await requireRole(MANAGEMENT_ROLES);
    const formId = input.formId.trim();
    const displayName = input.displayName.trim() || `Formulário Meta ${formId}`;
    if (!/^\d{5,30}$/.test(formId)) {
      return { ok: false, error: "ID de formulário Meta inválido (apenas dígitos)." };
    }
    const source = await upsertLeadSource(auth.organizationId, {
      provider: "meta_lead_ads",
      externalSourceId: formId,
      displayName: displayName.slice(0, 160),
      status: "active",
    });
    revalidatePath("/leads");
    return { ok: true, source };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Erro ao guardar formulário.",
    };
  }
}

export async function updateLeadStatusAction(
  leadId: string,
  input: { status?: LeadStatus; lostReason?: string; notes?: string }
): Promise<{ ok: boolean; lead?: LeadItem; error?: string }> {
  try {
    const auth = await requireRole(MANAGEMENT_ROLES);
    const lead = await updateLeadStatusAndNotes(
      auth.organizationId,
      leadId,
      auth.profileId,
      input
    );
    revalidatePath("/leads");
    revalidatePath("/customers");
    revalidatePath("/inbox");
    return { ok: true, lead };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof LeadValidationError || error instanceof Error
          ? error.message
          : "Erro ao atualizar lead.",
    };
  }
}

export async function loadLeadWhatsappMessagesAction(leadId: string): Promise<{
  ok: boolean;
  messages?: LeadWhatsappMessageItem[];
  error?: string;
}> {
  try {
    const auth = await requireRole(MANAGEMENT_ROLES);
    const messages = await listLeadWhatsappMessages(auth.organizationId, leadId);
    return { ok: true, messages };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Erro ao carregar mensagens WhatsApp.",
    };
  }
}

export async function sendLeadWhatsappMessageAction(
  leadId: string,
  body: string
): Promise<{
  ok: boolean;
  lead?: LeadItem;
  message?: LeadWhatsappMessageItem;
  requiresTemplate?: boolean;
  error?: string;
}> {
  try {
    const auth = await requireRole(MANAGEMENT_ROLES);
    const cleanBody = body.trim();
    if (!cleanBody) {
      return { ok: false, error: "Escreve a mensagem antes de enviar." };
    }

    const overview = await listLeadsOverview(auth.organizationId, { limit: 200 });
    const targetLead = overview.leads.find((l) => l.id === leadId);
    if (!targetLead) {
      return { ok: false, error: "Lead não encontrada." };
    }
    if (!targetLead.contactPhone) {
      return { ok: false, error: "Esta lead não tem número de telemóvel." };
    }

    const existingMsgs = await listLeadWhatsappMessages(auth.organizationId, leadId);
    const lastInbound = [...existingMsgs]
      .reverse()
      .find((m) => m.direction === "inbound" && m.waMessageId);

    const cfg = getWhatsappCloudConfig();
    const sent = await sendWhatsappCloudTextMessage({
      toPhone: targetLead.contactPhone,
      body: cleanBody,
      replyToWamid: lastInbound?.waMessageId,
    });

    if (!sent.ok) {
      return {
        ok: false,
        requiresTemplate: sent.requiresTemplate,
        error: sent.error ?? "Não foi possível enviar pelo WhatsApp Cloud API.",
      };
    }

    const recorded = await recordOutboundLeadWhatsappMessage(auth.organizationId, {
      leadId,
      waMessageId: sent.waMessageId,
      phoneNumberId: cfg.phoneNumberId,
      toPhone: sent.toDigits ?? targetLead.contactPhone,
      body: cleanBody,
      profileId: auth.profileId,
    });

    return { ok: true, lead: recorded.lead, message: recorded.message };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Erro ao enviar mensagem por WhatsApp.",
    };
  }
}

export async function logLeadWhatsappAction(leadId: string): Promise<{
  ok: boolean;
  lead?: LeadItem;
  error?: string;
}> {
  try {
    const auth = await requireRole(MANAGEMENT_ROLES);
    const lead = await logLeadWhatsappOpened(auth.organizationId, leadId, auth.profileId);
    return { ok: true, lead };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Erro ao registar contacto WhatsApp.",
    };
  }
}

export async function logLeadEmailAction(leadId: string): Promise<{
  ok: boolean;
  lead?: LeadItem;
  error?: string;
}> {
  try {
    const auth = await requireRole(MANAGEMENT_ROLES);
    const lead = await logLeadEmailOpened(auth.organizationId, leadId, auth.profileId);
    return { ok: true, lead };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Erro ao registar contacto por Email.",
    };
  }
}

export async function convertLeadAction(
  leadId: string,
  input: {
    existingCustomerId?: string;
    customerName?: string;
    customerEmail?: string;
    customerPhone?: string;
    vehicleMake: string;
    vehicleModel: string;
    vehicleYear?: number;
    vehicleBodyType?: BodyType;
    plateDisplay?: string;
  }
): Promise<{
  ok: boolean;
  lead?: LeadItem;
  customerId?: string;
  vehicleId?: string;
  error?: string;
}> {
  try {
    const auth = await requireRole(MANAGEMENT_ROLES);
    const result = await convertLeadToCustomerAndVehicle(
      auth.organizationId,
      leadId,
      auth.profileId,
      input
    );
    revalidatePath("/leads");
    revalidatePath("/customers");
    revalidatePath("/vehicles");
    return { ok: true, ...result };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof LeadValidationError || error instanceof Error
          ? error.message
          : "Erro ao converter lead.",
    };
  }
}

export async function createManualLeadAction(input: {
  contactName: string;
  contactPhone?: string;
  contactEmail?: string;
  vehicleText: string;
  serviceRequested: string;
  urgencyWindow?: LeadUrgencyWindow;
  notes?: string;
}): Promise<{ ok: boolean; lead?: LeadItem; error?: string }> {
  try {
    const auth = await requireRole(MANAGEMENT_ROLES);
    const lead = await createManualLead(auth.organizationId, auth.profileId, input);
    revalidatePath("/leads");
    return { ok: true, lead };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof LeadValidationError || error instanceof Error
          ? error.message
          : "Erro ao criar lead manual.",
    };
  }
}

export async function linkLeadQuoteAction(
  leadId: string,
  quoteId: string
): Promise<{
  ok: boolean;
  lead?: LeadItem;
  quote?: LeadQuoteSummary;
  error?: string;
}> {
  try {
    const auth = await requireRole(MANAGEMENT_ROLES);
    const result = await linkLeadToQuote(
      auth.organizationId,
      leadId,
      auth.profileId,
      quoteId
    );
    revalidatePath("/leads");
    revalidatePath("/quotes");
    return { ok: true, ...result };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof LeadValidationError || error instanceof Error
          ? error.message
          : "Erro ao associar orçamento à lead.",
    };
  }
}

export async function loadLeadActivitiesAction(leadId: string): Promise<{
  ok: boolean;
  activities?: LeadActivityItem[];
  error?: string;
}> {
  try {
    const auth = await requireRole(MANAGEMENT_ROLES);
    const activities = await listLeadActivities(auth.organizationId, leadId);
    return { ok: true, activities };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Erro ao carregar histórico.",
    };
  }
}

export async function createAndLinkLeadQuickQuoteAction(input: {
  leadId: string;
  existingCustomerId?: string;
  existingVehicleId?: string;
  matchedCustomerId?: string;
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
}): Promise<{
  ok: boolean;
  lead?: LeadItem;
  quote?: LeadQuoteSummary;
  error?: string;
}> {
  try {
    const auth = await requireRole(MANAGEMENT_ROLES);

    if (!input.options || input.options.length === 0) {
      return { ok: false, error: "Indica pelo menos uma opção com valor válido." };
    }

    let customerId = input.existingCustomerId;
    let vehicleId = input.existingVehicleId;

    if (!customerId || !vehicleId) {
      const parsedVehicle = parseVehicleText(input.vehicleLabel);
      const make = parsedVehicle.make?.trim() || input.vehicleLabel.trim() || "Viatura";
      const model = parsedVehicle.model?.trim() || input.vehicleLabel.trim() || "Modelo";

      const converted = await convertLeadToCustomerAndVehicle(
        auth.organizationId,
        input.leadId,
        auth.profileId,
        {
          existingCustomerId: input.matchedCustomerId,
          customerName: input.clientName.trim() || undefined,
          customerEmail: input.contactEmail?.trim() || undefined,
          customerPhone: input.contactPhone?.trim() || undefined,
          vehicleMake: make,
          vehicleModel: model,
          vehicleYear: parsedVehicle.year,
        }
      );
      customerId = converted.customerId;
      vehicleId = converted.vehicleId;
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

    const createdQuote = await createQuote(
      auth.organizationId,
      {
        customerId,
        vehicleId,
        intent: "send",
        notes: noteParts.length > 0 ? noteParts.join(" · ") : null,
        options: quoteOptions,
      },
      auth.profileId
    );

    const linked = await linkLeadToQuote(
      auth.organizationId,
      input.leadId,
      auth.profileId,
      createdQuote.id
    );

    revalidatePath("/leads");
    revalidatePath("/quotes");
    revalidatePath("/customers");
    revalidatePath("/vehicles");

    return { ok: true, lead: linked.lead, quote: linked.quote };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof LeadValidationError ||
        error instanceof QuoteError ||
        error instanceof Error
          ? error.message
          : "Erro ao guardar e associar orçamento à lead.",
    };
  }
}
