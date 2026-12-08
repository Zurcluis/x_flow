import { getPrimaryOrganizationId } from "@/server/org";
import {
  normalizeMetaFieldData,
  parseVehicleText,
} from "@/domains/leads/rules";
import {
  DEFAULT_META_LEAD_FORMS,
  type LeadSyncReport,
} from "@/domains/leads/types";
import {
  resolveMetaLeadProvider,
  type MetaLeadProvider,
  type MetaRawLead,
} from "./meta-provider";
import {
  listLeadSources,
  upsertExternalLead,
  upsertLeadSource,
} from "./repository";

function configuredFormSeed(): Array<{ formId: string; displayName: string; pageId?: string }> {
  const byId = new Map<string, { formId: string; displayName: string; pageId?: string }>();
  for (const item of DEFAULT_META_LEAD_FORMS) {
    byId.set(item.formId, item);
  }

  const extra = process.env.META_LEAD_FORM_IDS?.trim();
  if (extra) {
    for (const part of extra.split(",")) {
      const formId = part.trim();
      if (formId && !byId.has(formId)) {
        byId.set(formId, { formId, displayName: `Meta Form ${formId}` });
      }
    }
  }
  return Array.from(byId.values());
}

async function ingestRawMetaLead(
  organizationId: string,
  raw: MetaRawLead,
  formNameMap: Map<string, { id: string; name: string }>
): Promise<{ inserted: boolean }> {
  const normalized = normalizeMetaFieldData(raw.fieldData);
  const formMeta = raw.formId ? formNameMap.get(raw.formId) : undefined;
  const parsed = parseVehicleText(normalized.vehicleText);

  const result = await upsertExternalLead(organizationId, {
    sourceChannel: "meta_lead_ad",
    externalLeadId: raw.id,
    leadSourceId: formMeta?.id,
    platform: raw.platform ?? "fb",
    campaignName: raw.campaignName,
    adsetName: raw.adsetName,
    adId: raw.adId,
    adName: raw.adName,
    formId: raw.formId,
    formName: formMeta?.name,
    vehicleText: normalized.vehicleText,
    vehicleMake: normalized.vehicleMake ?? parsed.make,
    vehicleModel: normalized.vehicleModel ?? parsed.model,
    vehicleYear: normalized.vehicleYear ?? parsed.year,
    serviceRequested: normalized.serviceRequested,
    urgencyWindow: normalized.urgencyWindow,
    qualificationAnswers: normalized.qualificationAnswers,
    contactName: normalized.contactName,
    contactEmail: normalized.contactEmail,
    contactPhone: normalized.contactPhone,
    leadCreatedAt: raw.createdTime,
  });

  return { inserted: result.inserted };
}

export async function syncOrganizationMetaLeads(
  organizationId: string,
  options?: { formIds?: string[]; provider?: MetaLeadProvider }
): Promise<LeadSyncReport> {
  const provider = options?.provider ?? resolveMetaLeadProvider();
  const nowIso = new Date().toISOString();

  if (!provider.isConfigured()) {
    return {
      ok: false,
      provider: provider.mode,
      formsChecked: 0,
      leadsFetched: 0,
      leadsInserted: 0,
      leadsUpdated: 0,
      errors: [
        "Integração Meta Lead Ads não configurada (define META_LEADS_ACCESS_TOKEN ou COMPOSIO_API_KEY).",
      ],
      syncedAt: nowIso,
    };
  }

  let existingSources = await listLeadSources(organizationId);
  const existingIds = new Set(
    existingSources
      .filter((s) => s.provider === "meta_lead_ads")
      .map((s) => s.externalSourceId)
  );

  for (const seed of configuredFormSeed()) {
    if (!existingIds.has(seed.formId)) {
      await upsertLeadSource(organizationId, {
        provider: "meta_lead_ads",
        externalSourceId: seed.formId,
        displayName: seed.displayName,
        pageId: seed.pageId,
        status: "active",
      });
    }
  }

  existingSources = await listLeadSources(organizationId);
  const metaSources = existingSources.filter(
    (s) =>
      s.provider === "meta_lead_ads" &&
      s.status === "active" &&
      (!options?.formIds || options.formIds.includes(s.externalSourceId))
  );

  const formMetaMap = new Map<string, { id: string; name: string }>();
  for (const source of metaSources) {
    formMetaMap.set(source.externalSourceId, {
      id: source.id,
      name: source.displayName,
    });
  }

  let leadsFetched = 0;
  let leadsInserted = 0;
  let leadsUpdated = 0;
  const errors: string[] = [];

  for (const source of metaSources) {
    try {
      const rawLeads = await provider.listFormLeads(source.externalSourceId, 100);
      leadsFetched += rawLeads.length;

      for (const raw of rawLeads) {
        const res = await ingestRawMetaLead(organizationId, raw, formMetaMap);
        if (res.inserted) leadsInserted += 1;
        else leadsUpdated += 1;
      }

      await upsertLeadSource(organizationId, {
        provider: "meta_lead_ads",
        externalSourceId: source.externalSourceId,
        displayName: source.displayName,
        pageId: source.pageId,
        status: "active",
        lastSyncedAt: nowIso,
        lastError: null,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Erro ao sincronizar formulário Meta.";
      errors.push(`${source.displayName}: ${msg}`);
      await upsertLeadSource(organizationId, {
        provider: "meta_lead_ads",
        externalSourceId: source.externalSourceId,
        displayName: source.displayName,
        pageId: source.pageId,
        status: "active",
        lastError: msg.slice(0, 400),
      }).catch(() => undefined);
    }
  }

  return {
    ok: errors.length === 0,
    provider: provider.mode,
    formsChecked: metaSources.length,
    leadsFetched,
    leadsInserted,
    leadsUpdated,
    errors,
    syncedAt: nowIso,
  };
}

export interface MetaWebhookPayload {
  object?: string;
  entry?: Array<{
    id?: string;
    changes?: Array<{
      field?: string;
      value?: {
        leadgen_id?: string | number;
        form_id?: string | number;
        page_id?: string | number;
        ad_id?: string | number;
        created_time?: number;
      };
    }>;
  }>;
}

export async function ingestMetaWebhookPayload(
  payload: MetaWebhookPayload,
  options?: { provider?: MetaLeadProvider; organizationId?: string }
): Promise<{
  processed: number;
  inserted: number;
  updated: number;
  skipped: number;
  errors: string[];
}> {
  const provider = options?.provider ?? resolveMetaLeadProvider();
  const leadgenEvents: Array<{ leadgenId: string; formId?: string; adId?: string }> = [];

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field !== "leadgen") continue;
      const rawId = change.value?.leadgen_id;
      if (rawId === undefined || rawId === null) continue;
      leadgenEvents.push({
        leadgenId: String(rawId).trim(),
        formId: change.value?.form_id != null ? String(change.value.form_id) : undefined,
        adId: change.value?.ad_id != null ? String(change.value.ad_id) : undefined,
      });
    }
  }

  if (leadgenEvents.length === 0) {
    return { processed: 0, inserted: 0, updated: 0, skipped: 0, errors: [] };
  }

  if (!provider.isConfigured()) {
    return {
      processed: 0,
      inserted: 0,
      updated: 0,
      skipped: leadgenEvents.length,
      errors: ["Provider Meta não configurado para ler detalhes da lead."],
    };
  }

  const organizationId = options?.organizationId ?? (await getPrimaryOrganizationId());
  const sources = await listLeadSources(organizationId);
  const formMetaMap = new Map<string, { id: string; name: string }>();
  for (const s of sources) {
    if (s.provider === "meta_lead_ads") {
      formMetaMap.set(s.externalSourceId, { id: s.id, name: s.displayName });
    }
  }

  let processed = 0;
  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const evt of leadgenEvents) {
    try {
      const rawLead = await provider.fetchLeadById(evt.leadgenId);
      if (!rawLead) {
        skipped += 1;
        continue;
      }
      if (!rawLead.formId && evt.formId) rawLead.formId = evt.formId;
      if (!rawLead.adId && evt.adId) rawLead.adId = evt.adId;

      const res = await ingestRawMetaLead(organizationId, rawLead, formMetaMap);
      processed += 1;
      if (res.inserted) inserted += 1;
      else updated += 1;
    } catch (error) {
      errors.push(
        error instanceof Error ? error.message : `Falha ao ingerir lead ${evt.leadgenId}.`
      );
    }
  }

  return { processed, inserted, updated, skipped, errors };
}
