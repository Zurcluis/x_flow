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
  LeadSyncReport,
  LeadUrgencyWindow,
} from "@/domains/leads/types";
import { requireRole } from "@/server/auth";
import {
  convertLeadToCustomerAndVehicle,
  createManualLead,
  LeadValidationError,
  linkLeadToQuote,
  listLeadActivities,
  logLeadEmailOpened,
  logLeadWhatsappOpened,
  updateLeadStatusAndNotes,
  upsertLeadSource,
} from "@/server/leads/repository";
import { syncOrganizationMetaLeads } from "@/server/leads/sync";
import { syncQualifiedInboxLeads } from "@/server/leads/inbox-bridge";

export async function syncMetaLeadsAction(): Promise<{
  ok: boolean;
  report?: LeadSyncReport;
  error?: string;
}> {
  try {
    const auth = await requireRole(MANAGEMENT_ROLES);
    const [report] = await Promise.all([
      syncOrganizationMetaLeads(auth.organizationId),
      syncQualifiedInboxLeads(auth.organizationId).catch(() => ({ checked: 0, inserted: 0 })),
    ]);
    revalidatePath("/leads");
    return { ok: true, report };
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

export async function logLeadWhatsappAction(leadId: string): Promise<{
  ok: boolean;
  lead?: LeadItem;
  error?: string;
}> {
  try {
    const auth = await requireRole(MANAGEMENT_ROLES);
    const lead = await logLeadWhatsappOpened(auth.organizationId, leadId, auth.profileId);
    revalidatePath("/leads");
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
    revalidatePath("/leads");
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
