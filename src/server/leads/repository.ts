import { randomUUID } from "node:crypto";

import type { PoolClient } from "pg";
import { getDb, waitForBootstrap } from "@/lib/db";
import {
  formatPlateForDisplay,
  isValidPlate,
  normalizePlate,
} from "@/domains/vehicles/plate-normalizer";
import type { BodyType } from "@/domains/vehicles/types";
import {
  computeLeadPriorityScore,
  isLeadSlaOverdue,
  makeLeadReference,
  normalizeEmailValue,
  normalizeLeadPlatform,
  normalizeLeadService,
  normalizePtPhone,
  normalizeUrgencyWindow,
  parseVehicleText,
} from "@/domains/leads/rules";
import type {
  LeadActivityItem,
  LeadActivityType,
  LeadCustomerMatch,
  LeadItem,
  LeadQuoteSummary,
  LeadSourceChannel,
  LeadSourceItem,
  LeadStatus,
  LeadSummaryMetrics,
  LeadUrgencyWindow,
  LeadWhatsappMessageItem,
  WhatsappMessageDirection,
  WhatsappMessageStatus,
} from "@/domains/leads/types";
import type { ParsedWhatsappWebhook } from "./whatsapp-cloud";

type Row = Record<string, unknown>;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const VALID_STATUSES = new Set<LeadStatus>([
  "new",
  "contacted",
  "contacted_phone",
  "qualified",
  "quoted",
  "won",
  "lost",
  "spam",
  "duplicate",
]);

const VALID_BODY_TYPES = new Set<BodyType>([
  "sedan",
  "coupe",
  "suv",
  "wagon",
  "hatchback",
  "cabrio",
  "van",
  "motorcycle",
  "boat",
  "motorhome",
  "truck",
  "helmet",
  "part",
  "other",
]);

export class LeadValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LeadValidationError";
  }
}

function assertUuid(value: string, label: string): void {
  if (!UUID_RE.test(value)) {
    throw new LeadValidationError(`${label} inválido.`);
  }
}

function iso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function optIso(value: unknown): string | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  return iso(value);
}

function mapLeadRow(
  row: Row,
  matchedCustomer?: LeadCustomerMatch,
  linkedQuotes?: LeadQuoteSummary[]
): LeadItem {
  let answers: Record<string, string | string[]> = {};
  if (row.qualification_answers && typeof row.qualification_answers === "object") {
    answers = row.qualification_answers as Record<string, string | string[]>;
  }

  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    reference: String(row.reference),
    sourceChannel: row.source_channel as LeadSourceChannel,
    externalLeadId: String(row.external_lead_id),
    leadSourceId: row.lead_source_id ? String(row.lead_source_id) : undefined,
    websiteLeadId: row.website_lead_id ? String(row.website_lead_id) : undefined,
    inboxThreadId: row.inbox_thread_id ? String(row.inbox_thread_id) : undefined,
    platform: row.platform ? (row.platform as LeadItem["platform"]) : undefined,
    campaignName: row.campaign_name ? String(row.campaign_name) : undefined,
    adsetName: row.adset_name ? String(row.adset_name) : undefined,
    adId: row.ad_id ? String(row.ad_id) : undefined,
    adName: row.ad_name ? String(row.ad_name) : undefined,
    formId: row.form_id ? String(row.form_id) : undefined,
    formName: row.form_name ? String(row.form_name) : undefined,
    vehicleText: String(row.vehicle_text ?? ""),
    vehicleMake: row.vehicle_make ? String(row.vehicle_make) : undefined,
    vehicleModel: row.vehicle_model ? String(row.vehicle_model) : undefined,
    vehicleYear: row.vehicle_year != null ? Number(row.vehicle_year) : undefined,
    serviceRequested: String(row.service_requested ?? "advice"),
    urgencyWindow: (row.urgency_window as LeadUrgencyWindow) ?? "unknown",
    qualificationAnswers: answers,
    contactName: String(row.contact_name ?? ""),
    contactEmail: row.contact_email ? String(row.contact_email) : undefined,
    contactPhone: row.contact_phone ? String(row.contact_phone) : undefined,
    phoneNormalized: row.phone_normalized ? String(row.phone_normalized) : undefined,
    message: row.message ? String(row.message) : undefined,
    status: row.status as LeadStatus,
    priorityScore: Number(row.priority_score ?? 50),
    firstResponseAt: optIso(row.first_response_at),
    lostReason: row.lost_reason ? String(row.lost_reason) : undefined,
    notes: row.notes ? String(row.notes) : undefined,
    assignedProfileId: row.assigned_profile_id ? String(row.assigned_profile_id) : undefined,
    convertedCustomerId: row.converted_customer_id ? String(row.converted_customer_id) : undefined,
    convertedVehicleId: row.converted_vehicle_id ? String(row.converted_vehicle_id) : undefined,
    convertedQuoteId: row.converted_quote_id ? String(row.converted_quote_id) : undefined,
    leadCreatedAt: iso(row.lead_created_at),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    matchedCustomer,
    linkedQuotes,
  };
}

function mapLeadSourceRow(row: Row): LeadSourceItem {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    provider: row.provider as LeadSourceItem["provider"],
    externalSourceId: String(row.external_source_id),
    displayName: String(row.display_name),
    pageId: row.page_id ? String(row.page_id) : undefined,
    status: row.status as LeadSourceItem["status"],
    lastSyncedAt: optIso(row.last_synced_at),
    lastError: row.last_error ? String(row.last_error) : undefined,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function mapActivityRow(row: Row): LeadActivityItem {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    leadId: String(row.lead_id),
    actorProfileId: row.actor_profile_id ? String(row.actor_profile_id) : undefined,
    actorName: row.actor_name ? String(row.actor_name) : undefined,
    activityType: row.activity_type as LeadActivityType,
    summary: String(row.summary),
    metadata:
      row.metadata && typeof row.metadata === "object"
        ? (row.metadata as Record<string, unknown>)
        : {},
    createdAt: iso(row.created_at),
  };
}

async function withOrgTx<T>(
  organizationId: string,
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  assertUuid(organizationId, "Organização");
  const client = await getDb().connect();
  try {
    await waitForBootstrap(client);
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.current_organization_id', $1, true)", [
      organizationId,
    ]);
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export function computeLeadsSummary(leads: LeadItem[], now = new Date()): LeadSummaryMetrics {
  let newCount = 0;
  let slaAlertCount = 0;
  let urgentThisMonthCount = 0;
  let activePipelineCount = 0;
  let wonCount = 0;

  for (const lead of leads) {
    if (lead.status === "new") {
      newCount += 1;
      if (isLeadSlaOverdue(lead.leadCreatedAt, now)) {
        slaAlertCount += 1;
      }
    }
    if (
      lead.urgencyWindow === "este_mes" &&
      lead.status !== "lost" &&
      lead.status !== "spam" &&
      lead.status !== "duplicate" &&
      lead.status !== "won"
    ) {
      urgentThisMonthCount += 1;
    }
    if (
      lead.status === "contacted" ||
      lead.status === "contacted_phone" ||
      lead.status === "qualified" ||
      lead.status === "quoted"
    ) {
      activePipelineCount += 1;
    }
    if (lead.status === "won") {
      wonCount += 1;
    }
  }

  return {
    total: leads.length,
    newCount,
    slaAlertCount,
    urgentThisMonthCount,
    activePipelineCount,
    wonCount,
  };
}

export async function listLeadsOverview(
  organizationId: string,
  options?: { limit?: number }
): Promise<{
  leads: LeadItem[];
  sources: LeadSourceItem[];
  summary: LeadSummaryMetrics;
  recentQuotes: LeadQuoteSummary[];
}> {
  assertUuid(organizationId, "Organização");
  const limit = Math.max(1, Math.min(300, options?.limit ?? 200));

  return withOrgTx(organizationId, async (client) => {
    const [leadRes, sourceRes, customerRes, quoteRes] = await Promise.all([
      client.query<Row>(
        `SELECT *
         FROM leads
         WHERE organization_id = $1
         ORDER BY lead_created_at DESC
         LIMIT $2`,
        [organizationId, limit]
      ),
      client.query<Row>(
        `SELECT *
         FROM lead_sources
         WHERE organization_id = $1
         ORDER BY display_name ASC`,
        [organizationId]
      ),
      client.query<{ id: string; name: string; phone_normalized: string | null; email: string | null }>(
        `SELECT id, name, phone_normalized, email
         FROM customers
         WHERE organization_id = $1 AND status <> 'archived'`,
        [organizationId]
      ),
      client.query<Row>(
        `SELECT q.id, q.quote_number, q.status, q.public_token, q.customer_id, q.vehicle_id, q.created_at,
                c.name AS customer_name,
                v.make AS vehicle_make, v.model AS vehicle_model, v.plate_display AS vehicle_plate,
                COALESCE(
                  (SELECT qo.total_with_vat FROM quote_options qo WHERE qo.id = q.selected_option_id LIMIT 1),
                  (SELECT MAX(qo.total_with_vat) FROM quote_options qo WHERE qo.quote_id = q.id)
                ) AS total_with_vat
         FROM quotes q
         JOIN customers c ON c.id = q.customer_id
         JOIN vehicles v ON v.id = q.vehicle_id
         WHERE q.organization_id = $1
         ORDER BY q.created_at DESC
         LIMIT 60`,
        [organizationId]
      ),
    ]);

    const recentQuotes: LeadQuoteSummary[] = quoteRes.rows.map((qr) => ({
      id: String(qr.id),
      quoteNumber: String(qr.quote_number),
      status: String(qr.status ?? "draft"),
      publicToken: String(qr.public_token),
      customerId: String(qr.customer_id),
      customerName: String(qr.customer_name ?? ""),
      vehicleId: String(qr.vehicle_id),
      vehicleLabel: [qr.vehicle_make, qr.vehicle_model, qr.vehicle_plate]
        .filter((x) => typeof x === "string" && x.trim().length > 0)
        .join(" "),
      totalWithVat: qr.total_with_vat != null ? Number(qr.total_with_vat) : undefined,
      createdAt: iso(qr.created_at),
    }));

    const quotesById = new Map(recentQuotes.map((q) => [q.id, q]));
    const quotesByCustomer = new Map<string, LeadQuoteSummary[]>();
    const quotesByVehicle = new Map<string, LeadQuoteSummary[]>();
    for (const q of recentQuotes) {
      const custArr = quotesByCustomer.get(q.customerId) ?? [];
      custArr.push(q);
      quotesByCustomer.set(q.customerId, custArr);

      const vehArr = quotesByVehicle.get(q.vehicleId) ?? [];
      vehArr.push(q);
      quotesByVehicle.set(q.vehicleId, vehArr);
    }

    const phoneMap = new Map<string, { id: string; name: string }>();
    const emailMap = new Map<string, { id: string; name: string }>();
    for (const c of customerRes.rows) {
      const pn = normalizePtPhone(c.phone_normalized);
      if (pn && !phoneMap.has(pn)) {
        phoneMap.set(pn, { id: c.id, name: c.name });
      }
      const em = normalizeEmailValue(c.email);
      if (em && !emailMap.has(em)) {
        emailMap.set(em, { id: c.id, name: c.name });
      }
    }

    const leads = leadRes.rows.map((row) => {
      let matched: LeadCustomerMatch | undefined;
      if (!row.converted_customer_id) {
        const pn = normalizePtPhone(row.phone_normalized ? String(row.phone_normalized) : null);
        const byPhone = pn ? phoneMap.get(pn) : undefined;
        if (byPhone) {
          matched = {
            customerId: byPhone.id,
            customerName: byPhone.name,
            matchedBy: "phone",
          };
        } else {
          const em = normalizeEmailValue(row.contact_email ? String(row.contact_email) : null);
          const byEmail = em ? emailMap.get(em) : undefined;
          if (byEmail) {
            matched = {
              customerId: byEmail.id,
              customerName: byEmail.name,
              matchedBy: "email",
            };
          }
        }
      }

      const linkedMap = new Map<string, LeadQuoteSummary>();
      const convQuoteId = row.converted_quote_id ? String(row.converted_quote_id) : null;
      if (convQuoteId && quotesById.has(convQuoteId)) {
        linkedMap.set(convQuoteId, quotesById.get(convQuoteId)!);
      }
      const custId = row.converted_customer_id
        ? String(row.converted_customer_id)
        : matched?.customerId;
      if (custId) {
        for (const q of quotesByCustomer.get(custId) ?? []) {
          linkedMap.set(q.id, q);
        }
      }
      const vehId = row.converted_vehicle_id ? String(row.converted_vehicle_id) : null;
      if (vehId) {
        for (const q of quotesByVehicle.get(vehId) ?? []) {
          linkedMap.set(q.id, q);
        }
      }

      return mapLeadRow(row, matched, Array.from(linkedMap.values()));
    });

    const sources = sourceRes.rows.map(mapLeadSourceRow);
    const summary = computeLeadsSummary(leads);
    return { leads, sources, summary, recentQuotes };
  });
}

export async function listLeadActivities(
  organizationId: string,
  leadId: string
): Promise<LeadActivityItem[]> {
  assertUuid(organizationId, "Organização");
  assertUuid(leadId, "Lead");

  return withOrgTx(organizationId, async (client) => {
    const { rows } = await client.query<Row>(
      `SELECT a.*, p.name AS actor_name
       FROM lead_activities a
       LEFT JOIN profiles p ON p.id = a.actor_profile_id
       WHERE a.organization_id = $1 AND a.lead_id = $2
       ORDER BY a.created_at DESC
       LIMIT 40`,
      [organizationId, leadId]
    );
    return rows.map(mapActivityRow);
  });
}

export async function listLeadSources(organizationId: string): Promise<LeadSourceItem[]> {
  assertUuid(organizationId, "Organização");
  return withOrgTx(organizationId, async (client) => {
    const { rows } = await client.query<Row>(
      `SELECT *
       FROM lead_sources
       WHERE organization_id = $1
       ORDER BY display_name ASC`,
      [organizationId]
    );
    return rows.map(mapLeadSourceRow);
  });
}

export async function upsertLeadSource(
  organizationId: string,
  input: {
    provider: "meta_lead_ads" | "website" | "inbox";
    externalSourceId: string;
    displayName: string;
    pageId?: string;
    status?: "active" | "paused" | "error";
    lastSyncedAt?: string;
    lastError?: string | null;
  }
): Promise<LeadSourceItem> {
  return withOrgTx(organizationId, async (client) => {
    const { rows } = await client.query<Row>(
      `INSERT INTO lead_sources (
         organization_id, provider, external_source_id, display_name,
         page_id, status, last_synced_at, last_error, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
       ON CONFLICT (organization_id, provider, external_source_id) DO UPDATE SET
         display_name = EXCLUDED.display_name,
         page_id = COALESCE(EXCLUDED.page_id, lead_sources.page_id),
         status = COALESCE(EXCLUDED.status, lead_sources.status),
         last_synced_at = COALESCE(EXCLUDED.last_synced_at, lead_sources.last_synced_at),
         last_error = EXCLUDED.last_error,
         updated_at = NOW()
       RETURNING *`,
      [
        organizationId,
        input.provider,
        input.externalSourceId,
        input.displayName,
        input.pageId ?? null,
        input.status ?? "active",
        input.lastSyncedAt ?? null,
        input.lastError ?? null,
      ]
    );
    return mapLeadSourceRow(rows[0]);
  });
}

export interface UpsertExternalLeadInput {
  sourceChannel: LeadSourceChannel;
  externalLeadId: string;
  reference?: string;
  leadSourceId?: string;
  websiteLeadId?: string;
  inboxThreadId?: string;
  platform?: string;
  campaignName?: string;
  adsetName?: string;
  adId?: string;
  adName?: string;
  formId?: string;
  formName?: string;
  vehicleText: string;
  vehicleMake?: string;
  vehicleModel?: string;
  vehicleYear?: number;
  serviceRequested: string;
  urgencyWindow?: LeadUrgencyWindow;
  qualificationAnswers?: Record<string, string | string[]>;
  contactName: string;
  contactEmail?: string;
  contactPhone?: string;
  message?: string;
  leadCreatedAt?: string;
}

export async function upsertExternalLead(
  organizationId: string,
  input: UpsertExternalLeadInput
): Promise<{ lead: LeadItem; inserted: boolean }> {
  return withOrgTx(organizationId, async (client) => {
    const parsedVehicle = parseVehicleText(input.vehicleText);
    const vehicleMake = input.vehicleMake ?? parsedVehicle.make ?? null;
    const vehicleModel = input.vehicleModel ?? parsedVehicle.model ?? null;
    const vehicleYear = input.vehicleYear ?? parsedVehicle.year ?? null;
    const serviceRequested = normalizeLeadService(input.serviceRequested);
    const urgencyWindow = normalizeUrgencyWindow(input.urgencyWindow);
    const contactEmail = normalizeEmailValue(input.contactEmail) ?? null;
    const contactPhone = input.contactPhone?.trim() || null;
    const phoneNormalized = normalizePtPhone(contactPhone) || null;
    const platform = input.platform ? normalizeLeadPlatform(input.platform) : null;
    const reference =
      input.reference?.trim() || makeLeadReference(input.sourceChannel, input.externalLeadId);
    const priorityScore = computeLeadPriorityScore({
      urgencyWindow,
      serviceRequested,
      hasPhone: Boolean(contactPhone),
      vehicleText: input.vehicleText,
    });
    const leadCreatedAt = input.leadCreatedAt || new Date().toISOString();

    const { rows } = await client.query<Row & { inserted_flag: boolean }>(
      `INSERT INTO leads (
         organization_id, reference, source_channel, external_lead_id,
         lead_source_id, website_lead_id, inbox_thread_id,
         platform, campaign_name, adset_name, ad_id, ad_name, form_id, form_name,
         vehicle_text, vehicle_make, vehicle_model, vehicle_year,
         service_requested, urgency_window, qualification_answers,
         contact_name, contact_email, contact_phone, phone_normalized, message,
         status, priority_score, lead_created_at, updated_at
       ) VALUES (
         $1, $2, $3, $4,
         $5, $6, $7,
         $8, $9, $10, $11, $12, $13, $14,
         $15, $16, $17, $18,
         $19, $20, $21::jsonb,
         $22, $23, $24, $25, $26,
         'new', $27, $28, NOW()
       )
       ON CONFLICT (organization_id, source_channel, external_lead_id) DO UPDATE SET
         lead_source_id = COALESCE(EXCLUDED.lead_source_id, leads.lead_source_id),
         platform = COALESCE(EXCLUDED.platform, leads.platform),
         campaign_name = COALESCE(EXCLUDED.campaign_name, leads.campaign_name),
         adset_name = COALESCE(EXCLUDED.adset_name, leads.adset_name),
         ad_id = COALESCE(EXCLUDED.ad_id, leads.ad_id),
         ad_name = COALESCE(EXCLUDED.ad_name, leads.ad_name),
         form_id = COALESCE(EXCLUDED.form_id, leads.form_id),
         form_name = COALESCE(EXCLUDED.form_name, leads.form_name),
         vehicle_text = CASE WHEN leads.vehicle_text = '' THEN EXCLUDED.vehicle_text ELSE leads.vehicle_text END,
         vehicle_make = COALESCE(leads.vehicle_make, EXCLUDED.vehicle_make),
         vehicle_model = COALESCE(leads.vehicle_model, EXCLUDED.vehicle_model),
         vehicle_year = COALESCE(leads.vehicle_year, EXCLUDED.vehicle_year),
         qualification_answers = CASE
           WHEN leads.qualification_answers = '{}'::jsonb THEN EXCLUDED.qualification_answers
           ELSE leads.qualification_answers
         END,
         updated_at = NOW()
       RETURNING *, (xmax = 0) AS inserted_flag`,
      [
        organizationId,
        reference,
        input.sourceChannel,
        input.externalLeadId,
        input.leadSourceId ?? null,
        input.websiteLeadId ?? null,
        input.inboxThreadId ?? null,
        platform,
        input.campaignName ?? null,
        input.adsetName ?? null,
        input.adId ?? null,
        input.adName ?? null,
        input.formId ?? null,
        input.formName ?? null,
        input.vehicleText.trim(),
        vehicleMake,
        vehicleModel,
        vehicleYear,
        serviceRequested,
        urgencyWindow,
        JSON.stringify(input.qualificationAnswers ?? {}),
        input.contactName.trim() || "Lead",
        contactEmail,
        contactPhone,
        phoneNormalized,
        input.message ?? null,
        priorityScore,
        leadCreatedAt,
      ]
    );

    const row = rows[0];
    const inserted = Boolean(row.inserted_flag);
    if (inserted) {
      await client.query(
        `INSERT INTO lead_activities (
           organization_id, lead_id, activity_type, summary, metadata
         ) VALUES ($1, $2, 'created', $3, $4::jsonb)`,
        [
          organizationId,
          row.id,
          `Lead recebida (${input.sourceChannel === "meta_lead_ad" ? input.adName || "Meta Ads" : input.sourceChannel})`,
          JSON.stringify({ sourceChannel: input.sourceChannel, formId: input.formId ?? null }),
        ]
      );
    }

    return { lead: mapLeadRow(row), inserted };
  });
}

export async function updateLeadStatusAndNotes(
  organizationId: string,
  leadId: string,
  profileId: string | undefined,
  input: {
    status?: LeadStatus;
    lostReason?: string;
    notes?: string;
  }
): Promise<LeadItem> {
  assertUuid(leadId, "Lead");
  if (input.status && !VALID_STATUSES.has(input.status)) {
    throw new LeadValidationError("Estado de lead inválido.");
  }

  return withOrgTx(organizationId, async (client) => {
    const { rows: existingRows } = await client.query<Row>(
      `SELECT * FROM leads WHERE organization_id = $1 AND id = $2 FOR UPDATE`,
      [organizationId, leadId]
    );
    const existing = existingRows[0];
    if (!existing) {
      throw new LeadValidationError("Lead não encontrada.");
    }

    const nextStatus = input.status ?? (existing.status as LeadStatus);
    const nextNotes = input.notes !== undefined ? input.notes.trim() || null : existing.notes;
    const nextLostReason =
      nextStatus === "lost"
        ? (input.lostReason?.trim() || (existing.lost_reason as string | null) || null)
        : input.status
        ? null
        : existing.lost_reason;

    const markResponded =
      nextStatus !== "new" && nextStatus !== "spam" && nextStatus !== "duplicate";

    const { rows: updatedRows } = await client.query<Row>(
      `UPDATE leads
       SET status = $1,
           lost_reason = $2,
           notes = $3,
           first_response_at = CASE
             WHEN $4::boolean THEN COALESCE(first_response_at, NOW())
             ELSE first_response_at
           END,
           updated_at = NOW()
       WHERE organization_id = $5 AND id = $6
       RETURNING *`,
      [nextStatus, nextLostReason, nextNotes, markResponded, organizationId, leadId]
    );

    const updated = updatedRows[0];

    if (updated.website_lead_id && input.status) {
      await client.query(
        `UPDATE website_leads
         SET status = $1,
             lost_reason = $2,
             notes = $3,
             first_response_at = COALESCE(first_response_at, $4),
             updated_at = NOW()
         WHERE organization_id = $5 AND id = $6`,
        [
          nextStatus,
          nextLostReason,
          nextNotes,
          updated.first_response_at,
          organizationId,
          updated.website_lead_id,
        ]
      );
    }

    if (input.status && input.status !== existing.status) {
      await client.query(
        `INSERT INTO lead_activities (
           organization_id, lead_id, actor_profile_id, activity_type, summary, metadata
         ) VALUES ($1, $2, $3, 'status_changed', $4, $5::jsonb)`,
        [
          organizationId,
          leadId,
          profileId ?? null,
          `Estado alterado para ${nextStatus}`,
          JSON.stringify({ from: existing.status, to: nextStatus, lostReason: nextLostReason }),
        ]
      );
    } else if (input.notes !== undefined && input.notes.trim() !== String(existing.notes ?? "")) {
      await client.query(
        `INSERT INTO lead_activities (
           organization_id, lead_id, actor_profile_id, activity_type, summary
         ) VALUES ($1, $2, $3, 'note_added', $4)`,
        [organizationId, leadId, profileId ?? null, "Notas comerciais atualizadas"]
      );
    }

    return mapLeadRow(updated);
  });
}

export async function logLeadWhatsappOpened(
  organizationId: string,
  leadId: string,
  profileId: string | undefined
): Promise<LeadItem> {
  assertUuid(leadId, "Lead");

  return withOrgTx(organizationId, async (client) => {
    const { rows } = await client.query<Row>(
      `UPDATE leads
       SET status = CASE WHEN status = 'new' THEN 'contacted' ELSE status END,
           first_response_at = COALESCE(first_response_at, NOW()),
           updated_at = NOW()
       WHERE organization_id = $1 AND id = $2
       RETURNING *`,
      [organizationId, leadId]
    );
    const updated = rows[0];
    if (!updated) {
      throw new LeadValidationError("Lead não encontrada.");
    }

    if (updated.website_lead_id) {
      await client.query(
        `UPDATE website_leads
         SET status = CASE WHEN status = 'new' THEN 'contacted' ELSE status END,
             first_response_at = COALESCE(first_response_at, NOW()),
             updated_at = NOW()
         WHERE organization_id = $1 AND id = $2`,
        [organizationId, updated.website_lead_id]
      );
    }

    await client.query(
      `INSERT INTO lead_activities (
         organization_id, lead_id, actor_profile_id, activity_type, summary
       ) VALUES ($1, $2, $3, 'whatsapp_opened', 'Contacto WhatsApp iniciado')`,
      [organizationId, leadId, profileId ?? null]
    );

    return mapLeadRow(updated);
  });
}

export async function logLeadEmailOpened(
  organizationId: string,
  leadId: string,
  profileId: string | undefined
): Promise<LeadItem> {
  assertUuid(leadId, "Lead");

  return withOrgTx(organizationId, async (client) => {
    const { rows } = await client.query<Row>(
      `UPDATE leads
       SET status = CASE WHEN status = 'new' THEN 'contacted' ELSE status END,
           first_response_at = COALESCE(first_response_at, NOW()),
           updated_at = NOW()
       WHERE organization_id = $1 AND id = $2
       RETURNING *`,
      [organizationId, leadId]
    );
    const updated = rows[0];
    if (!updated) {
      throw new LeadValidationError("Lead não encontrada.");
    }

    if (updated.website_lead_id) {
      await client.query(
        `UPDATE website_leads
         SET status = CASE WHEN status = 'new' THEN 'contacted' ELSE status END,
             first_response_at = COALESCE(first_response_at, NOW()),
             updated_at = NOW()
         WHERE organization_id = $1 AND id = $2`,
        [organizationId, updated.website_lead_id]
      );
    }

    await client.query(
      `INSERT INTO lead_activities (
         organization_id, lead_id, actor_profile_id, activity_type, summary, metadata
       ) VALUES ($1, $2, $3, 'note_added', 'Contacto por Email iniciado', '{"channel":"email"}'::jsonb)`,
      [organizationId, leadId, profileId ?? null]
    );

    return mapLeadRow(updated);
  });
}

export async function convertLeadToCustomerAndVehicle(
  organizationId: string,
  leadId: string,
  profileId: string | undefined,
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
  lead: LeadItem;
  customerId: string;
  vehicleId: string;
}> {
  assertUuid(leadId, "Lead");
  const make = input.vehicleMake.trim();
  const model = input.vehicleModel.trim();
  if (!make || !model) {
    throw new LeadValidationError("Indica a marca e o modelo da viatura para converter.");
  }

  const bodyType: BodyType =
    input.vehicleBodyType && VALID_BODY_TYPES.has(input.vehicleBodyType)
      ? input.vehicleBodyType
      : "sedan";

  const rawPlate = input.plateDisplay?.trim() ?? "";
  let plateDisplay: string | null = null;
  let plateNormalized: string | null = null;
  if (rawPlate) {
    if (isValidPlate(rawPlate)) {
      plateDisplay = formatPlateForDisplay(rawPlate);
      plateNormalized = normalizePlate(rawPlate);
    } else {
      plateDisplay = rawPlate.slice(0, 50);
      plateNormalized = normalizePlate(rawPlate) || plateDisplay.toUpperCase();
    }
  }

  return withOrgTx(organizationId, async (client) => {
    const { rows: leadRows } = await client.query<Row>(
      `SELECT * FROM leads WHERE organization_id = $1 AND id = $2 FOR UPDATE`,
      [organizationId, leadId]
    );
    const lead = leadRows[0];
    if (!lead) {
      throw new LeadValidationError("Lead não encontrada.");
    }

    let customerId = input.existingCustomerId?.trim() || (lead.converted_customer_id ? String(lead.converted_customer_id) : "");
    if (customerId) {
      assertUuid(customerId, "Cliente");
      const { rows: custRows } = await client.query<{ id: string }>(
        `SELECT id FROM customers WHERE organization_id = $1 AND id = $2 FOR SHARE`,
        [organizationId, customerId]
      );
      if (custRows.length === 0) {
        throw new LeadValidationError("O cliente selecionado não pertence a esta organização.");
      }
    } else {
      const name = (input.customerName?.trim() || String(lead.contact_name)).slice(0, 120);
      const email = normalizeEmailValue(input.customerEmail ?? (lead.contact_email as string | null)) ?? "";
      const phone = (input.customerPhone?.trim() || String(lead.contact_phone ?? "")).slice(0, 40);
      const phoneNorm = normalizePtPhone(phone);
      const preferred = phone ? "whatsapp" : "email";
      const source =
        lead.source_channel === "meta_lead_ad"
          ? "meta_ads"
          : lead.source_channel === "website"
          ? "website"
          : String(lead.source_channel);

      const { rows: createdCust } = await client.query<{ id: string }>(
        `INSERT INTO customers (
           organization_id, type, name, email, phone, phone_normalized,
           preferred_channel, notes, status, source
         ) VALUES ($1, 'individual', $2, $3, $4, $5, $6, $7, 'lead', $8)
         RETURNING id`,
        [
          organizationId,
          name,
          email,
          phone,
          phoneNorm,
          preferred,
          `Origem Centro de Leads (${String(lead.reference)})`,
          source,
        ]
      );
      customerId = createdCust[0].id;
    }

    let vehicleId = lead.converted_vehicle_id ? String(lead.converted_vehicle_id) : "";
    if (!vehicleId && plateNormalized) {
      const { rows: byPlate } = await client.query<{ id: string }>(
        `SELECT id FROM vehicles WHERE organization_id = $1 AND plate_normalized = $2 LIMIT 1`,
        [organizationId, plateNormalized]
      );
      if (byPlate[0]) {
        vehicleId = byPlate[0].id;
      }
    }

    if (!vehicleId) {
      const generationYear =
        input.vehicleYear && input.vehicleYear >= 1950 && input.vehicleYear <= 2100
          ? input.vehicleYear
          : lead.vehicle_year != null
          ? Number(lead.vehicle_year)
          : new Date().getUTCFullYear();

      const { rows: createdVehicle } = await client.query<{ id: string }>(
        `INSERT INTO vehicles (
           organization_id, item_type, plate_display, plate_normalized,
           make, model, generation_year, body_type,
           original_color_name, original_color_family, notes
         ) VALUES ($1, 'vehicle', $2, $3, $4, $5, $6, $7, 'Por identificar', 'other', $8)
         RETURNING id`,
        [
          organizationId,
          plateDisplay,
          plateNormalized,
          make.slice(0, 100),
          model.slice(0, 100),
          generationYear,
          bodyType,
          `Criada a partir da lead ${String(lead.reference)} (${String(lead.vehicle_text || make + " " + model)})`,
        ]
      );
      vehicleId = createdVehicle[0].id;

      await client.query(
        `INSERT INTO vehicle_customer_links (
           organization_id, vehicle_id, customer_id, relationship_type, is_current
         ) VALUES ($1, $2, $3, 'owner', TRUE)`,
        [organizationId, vehicleId, customerId]
      );
    }

    const { rows: updatedLeadRows } = await client.query<Row>(
      `UPDATE leads
       SET converted_customer_id = $1,
           converted_vehicle_id = $2,
           vehicle_make = COALESCE(vehicle_make, $3),
           vehicle_model = COALESCE(vehicle_model, $4),
           status = CASE WHEN status IN ('new', 'contacted', 'contacted_phone') THEN 'qualified' ELSE status END,
           first_response_at = COALESCE(first_response_at, NOW()),
           updated_at = NOW()
       WHERE organization_id = $5 AND id = $6
       RETURNING *`,
      [customerId, vehicleId, make, model, organizationId, leadId]
    );

    if (lead.website_lead_id) {
      await client.query(
        `UPDATE website_leads
         SET converted_customer_id = $1,
             converted_vehicle_id = $2,
             status = CASE WHEN status IN ('new', 'contacted', 'contacted_phone') THEN 'qualified' ELSE status END,
             first_response_at = COALESCE(first_response_at, NOW()),
             updated_at = NOW()
         WHERE organization_id = $3 AND id = $4`,
        [customerId, vehicleId, organizationId, lead.website_lead_id]
      );
    }

    await client.query(
      `INSERT INTO lead_activities (
         organization_id, lead_id, actor_profile_id, activity_type, summary, metadata
       ) VALUES ($1, $2, $3, 'converted_customer', $4, $5::jsonb)`,
      [
        organizationId,
        leadId,
        profileId ?? null,
        `Convertida em cliente + viatura (${make} ${model})`,
        JSON.stringify({ customerId, vehicleId }),
      ]
    );

    return {
      lead: mapLeadRow(updatedLeadRows[0]),
      customerId,
      vehicleId,
    };
  });
}

export async function createManualLead(
  organizationId: string,
  profileId: string | undefined,
  input: {
    contactName: string;
    contactPhone?: string;
    contactEmail?: string;
    vehicleText: string;
    serviceRequested: string;
    urgencyWindow?: LeadUrgencyWindow;
    notes?: string;
  }
): Promise<LeadItem> {
  const contactName = input.contactName.trim();
  if (contactName.length < 2) {
    throw new LeadValidationError("O nome do contacto é obrigatório.");
  }
  const vehicleText = input.vehicleText.trim();
  if (vehicleText.length < 2) {
    throw new LeadValidationError("Indica a viatura pretendida.");
  }

  const externalLeadId = randomUUID();
  const { lead } = await upsertExternalLead(organizationId, {
    sourceChannel: "manual",
    externalLeadId,
    platform: "other",
    vehicleText,
    serviceRequested: input.serviceRequested,
    urgencyWindow: input.urgencyWindow ?? "unknown",
    contactName,
    contactPhone: input.contactPhone,
    contactEmail: input.contactEmail,
    message: input.notes?.trim() || undefined,
    leadCreatedAt: new Date().toISOString(),
  });

  if (profileId) {
    await withOrgTx(organizationId, async (client) => {
      await client.query(
        `UPDATE leads SET assigned_profile_id = $1 WHERE organization_id = $2 AND id = $3`,
        [profileId, organizationId, lead.id]
      );
    });
  }

  return lead;
}

export async function linkLeadToQuote(
  organizationId: string,
  leadId: string,
  profileId: string | undefined,
  quoteId: string
): Promise<{ lead: LeadItem; quote: LeadQuoteSummary }> {
  assertUuid(leadId, "Lead");
  assertUuid(quoteId, "Orçamento");

  return withOrgTx(organizationId, async (client) => {
    const { rows: quoteRows } = await client.query<Row>(
      `SELECT q.id, q.quote_number, q.status, q.public_token, q.customer_id, q.vehicle_id, q.created_at,
              c.name AS customer_name,
              v.make AS vehicle_make, v.model AS vehicle_model, v.plate_display AS vehicle_plate,
              COALESCE(
                (SELECT qo.total_with_vat FROM quote_options qo WHERE qo.id = q.selected_option_id LIMIT 1),
                (SELECT MAX(qo.total_with_vat) FROM quote_options qo WHERE qo.quote_id = q.id)
              ) AS total_with_vat
       FROM quotes q
       JOIN customers c ON c.id = q.customer_id
       JOIN vehicles v ON v.id = q.vehicle_id
       WHERE q.organization_id = $1 AND q.id = $2
       LIMIT 1`,
      [organizationId, quoteId]
    );
    const qr = quoteRows[0];
    if (!qr) {
      throw new LeadValidationError("Orçamento não encontrado nesta organização.");
    }

    const quote: LeadQuoteSummary = {
      id: String(qr.id),
      quoteNumber: String(qr.quote_number),
      status: String(qr.status ?? "draft"),
      publicToken: String(qr.public_token),
      customerId: String(qr.customer_id),
      customerName: String(qr.customer_name ?? ""),
      vehicleId: String(qr.vehicle_id),
      vehicleLabel: [qr.vehicle_make, qr.vehicle_model, qr.vehicle_plate]
        .filter((x) => typeof x === "string" && x.trim().length > 0)
        .join(" "),
      totalWithVat: qr.total_with_vat != null ? Number(qr.total_with_vat) : undefined,
      createdAt: iso(qr.created_at),
    };

    const { rows: updatedRows } = await client.query<Row>(
      `UPDATE leads
       SET converted_quote_id = $1,
           converted_customer_id = COALESCE(converted_customer_id, $2),
           converted_vehicle_id = COALESCE(converted_vehicle_id, $3),
           status = CASE WHEN status = 'won' THEN 'won' ELSE 'quoted' END,
           first_response_at = COALESCE(first_response_at, NOW()),
           updated_at = NOW()
       WHERE organization_id = $4 AND id = $5
       RETURNING *`,
      [quote.id, quote.customerId, quote.vehicleId, organizationId, leadId]
    );
    const updated = updatedRows[0];
    if (!updated) {
      throw new LeadValidationError("Lead não encontrada.");
    }

    if (updated.website_lead_id) {
      await client.query(
        `UPDATE website_leads
         SET converted_quote_id = $1,
             converted_customer_id = COALESCE(converted_customer_id, $2),
             converted_vehicle_id = COALESCE(converted_vehicle_id, $3),
             status = CASE WHEN status = 'won' THEN 'won' ELSE 'quoted' END,
             first_response_at = COALESCE(first_response_at, NOW()),
             updated_at = NOW()
         WHERE organization_id = $4 AND id = $5`,
        [quote.id, quote.customerId, quote.vehicleId, organizationId, updated.website_lead_id]
      );
    }

    await client.query(
      `INSERT INTO lead_activities (
         organization_id, lead_id, actor_profile_id, activity_type, summary, metadata
       ) VALUES ($1, $2, $3, 'converted_quote', $4, $5::jsonb)`,
      [
        organizationId,
        leadId,
        profileId ?? null,
        `Orçamento associado: ${quote.quoteNumber}`,
        JSON.stringify({ quoteId: quote.id, quoteNumber: quote.quoteNumber }),
      ]
    );

    return { lead: mapLeadRow(updated, undefined, [quote]), quote };
  });
}

function mapWhatsappMessageRow(row: Row): LeadWhatsappMessageItem {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    leadId: String(row.lead_id),
    waMessageId: row.wa_message_id ? String(row.wa_message_id) : undefined,
    phoneNumberId: row.phone_number_id ? String(row.phone_number_id) : undefined,
    waContactPhone: String(row.wa_contact_phone),
    direction: row.direction as WhatsappMessageDirection,
    messageType: String(row.message_type ?? "text"),
    body: String(row.body ?? ""),
    status: row.status as WhatsappMessageStatus,
    errorMessage: row.error_message ? String(row.error_message) : undefined,
    sentByProfileId: row.sent_by_profile_id ? String(row.sent_by_profile_id) : undefined,
    messageTimestamp: iso(row.message_timestamp),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

export async function listLeadWhatsappMessages(
  organizationId: string,
  leadId: string
): Promise<LeadWhatsappMessageItem[]> {
  assertUuid(leadId, "Lead");
  return withOrgTx(organizationId, async (client) => {
    const { rows } = await client.query<Row>(
      `SELECT *
       FROM lead_whatsapp_messages
       WHERE organization_id = $1 AND lead_id = $2
       ORDER BY message_timestamp ASC, created_at ASC
       LIMIT 100`,
      [organizationId, leadId]
    );
    return rows.map(mapWhatsappMessageRow);
  });
}

export async function recordOutboundLeadWhatsappMessage(
  organizationId: string,
  input: {
    leadId: string;
    waMessageId?: string;
    phoneNumberId?: string;
    toPhone: string;
    body: string;
    profileId?: string;
  }
): Promise<{ lead: LeadItem; message: LeadWhatsappMessageItem }> {
  assertUuid(input.leadId, "Lead");

  return withOrgTx(organizationId, async (client) => {
    const { rows: leadRows } = await client.query<Row>(
      `UPDATE leads
       SET status = CASE WHEN status = 'new' THEN 'contacted' ELSE status END,
           first_response_at = COALESCE(first_response_at, NOW()),
           updated_at = NOW()
       WHERE organization_id = $1 AND id = $2
       RETURNING *`,
      [organizationId, input.leadId]
    );
    const updated = leadRows[0];
    if (!updated) {
      throw new LeadValidationError("Lead não encontrada.");
    }

    if (updated.website_lead_id) {
      await client.query(
        `UPDATE website_leads
         SET status = CASE WHEN status = 'new' THEN 'contacted' ELSE status END,
             first_response_at = COALESCE(first_response_at, NOW()),
             updated_at = NOW()
         WHERE organization_id = $1 AND id = $2`,
        [organizationId, updated.website_lead_id]
      );
    }

    const { rows: msgRows } = await client.query<Row>(
      `INSERT INTO lead_whatsapp_messages (
         organization_id, lead_id, wa_message_id, phone_number_id,
         wa_contact_phone, direction, message_type, body, status,
         sent_by_profile_id, message_timestamp
       ) VALUES ($1, $2, $3, $4, $5, 'outbound', 'text', $6, 'sent', $7, NOW())
       RETURNING *`,
      [
        organizationId,
        input.leadId,
        input.waMessageId ?? null,
        input.phoneNumberId ?? null,
        input.toPhone,
        input.body,
        input.profileId ?? null,
      ]
    );

    const preview =
      input.body.length > 90 ? `${input.body.slice(0, 87)}...` : input.body;
    await client.query(
      `INSERT INTO lead_activities (
         organization_id, lead_id, actor_profile_id, activity_type, summary, metadata
       ) VALUES ($1, $2, $3, 'whatsapp_sent', $4, $5::jsonb)`,
      [
        organizationId,
        input.leadId,
        input.profileId ?? null,
        `WhatsApp enviado: ${preview}`,
        JSON.stringify({ waMessageId: input.waMessageId ?? null }),
      ]
    );

    return {
      lead: mapLeadRow(updated),
      message: mapWhatsappMessageRow(msgRows[0]),
    };
  });
}

export async function ingestWhatsappWebhook(
  organizationId: string,
  parsed: ParsedWhatsappWebhook
): Promise<{ inboundSaved: number; statusesUpdated: number }> {
  return withOrgTx(organizationId, async (client) => {
    let inboundSaved = 0;
    let statusesUpdated = 0;

    for (const msg of parsed.inboundMessages) {
      const normalized = normalizePtPhone(msg.fromPhone) || msg.fromPhone.replace(/\D/g, "");
      if (!normalized) continue;

      const { rows: existingLeadRows } = await client.query<Row>(
        `SELECT id, status
         FROM leads
         WHERE organization_id = $1
           AND phone_normalized = $2
           AND status NOT IN ('duplicate', 'spam')
         ORDER BY lead_created_at DESC
         LIMIT 1`,
        [organizationId, normalized]
      );

      let leadId: string;
      if (existingLeadRows[0]?.id) {
        leadId = String(existingLeadRows[0].id);
        await client.query(
          `UPDATE leads SET updated_at = NOW() WHERE organization_id = $1 AND id = $2`,
          [organizationId, leadId]
        );
      } else {
        const ref = makeLeadReference("whatsapp", msg.waMessageId);
        const displayPhone = normalized.length === 9 ? `+351 ${normalized}` : `+${msg.fromPhone.replace(/\D/g, "")}`;
        const contactName = msg.contactName?.trim() || `WhatsApp ${displayPhone}`;
        const parsedVehicle = parseVehicleText(msg.body);
        const vehicleText = parsedVehicle.make ? msg.body.slice(0, 160) : "";
        const priority = computeLeadPriorityScore({
          urgencyWindow: "unknown",
          serviceRequested: "advice",
          hasPhone: true,
          vehicleText,
        });
        const { rows: insertedLead } = await client.query<Row>(
          `INSERT INTO leads (
             organization_id, reference, source_channel, external_lead_id,
             platform, vehicle_text, vehicle_make, vehicle_model, vehicle_year,
             service_requested, urgency_window, contact_name, contact_phone,
             phone_normalized, message, status, priority_score, lead_created_at
           ) VALUES (
             $1, $2, 'whatsapp', $3,
             'other', $4, $5, $6, $7,
             'advice', 'unknown', $8, $9,
             $10, $11, 'new', $12, $13::timestamptz
           )
           ON CONFLICT (organization_id, source_channel, external_lead_id) DO UPDATE
             SET updated_at = NOW()
           RETURNING id`,
          [
            organizationId,
            ref,
            msg.waMessageId,
            parsedVehicle.make ? msg.body.slice(0, 160) : "",
            parsedVehicle.make ?? null,
            parsedVehicle.model ?? null,
            parsedVehicle.year ?? null,
            contactName,
            displayPhone,
            normalized,
            msg.body,
            priority,
            msg.timestampIso,
          ]
        );
        leadId = String(insertedLead[0].id);
      }

      const { rowCount: msgInserted } = await client.query(
        `INSERT INTO lead_whatsapp_messages (
           organization_id, lead_id, wa_message_id, phone_number_id,
           wa_contact_phone, direction, message_type, body, status,
           raw_payload, message_timestamp
         ) VALUES ($1, $2, $3, $4, $5, 'inbound', $6, $7, 'received', $8::jsonb, $9::timestamptz)
         ON CONFLICT (organization_id, wa_message_id) WHERE wa_message_id IS NOT NULL DO NOTHING`,
        [
          organizationId,
          leadId,
          msg.waMessageId,
          msg.phoneNumberId ?? null,
          msg.fromPhone,
          msg.messageType,
          msg.body,
          JSON.stringify(msg.raw),
          msg.timestampIso,
        ]
      );

      if ((msgInserted ?? 0) > 0) {
        inboundSaved += 1;
        const preview =
          msg.body.length > 90 ? `${msg.body.slice(0, 87)}...` : msg.body;
        await client.query(
          `INSERT INTO lead_activities (
             organization_id, lead_id, activity_type, summary, metadata
           ) VALUES ($1, $2, 'whatsapp_received', $3, $4::jsonb)`,
          [
            organizationId,
            leadId,
            `WhatsApp recebido: ${preview}`,
            JSON.stringify({ waMessageId: msg.waMessageId }),
          ]
        );
      }
    }

    for (const st of parsed.statusUpdates) {
      const { rowCount } = await client.query(
        `UPDATE lead_whatsapp_messages
         SET status = $1,
             error_message = COALESCE($2, error_message),
             updated_at = NOW()
         WHERE organization_id = $3 AND wa_message_id = $4`,
        [st.status, st.errorMessage ?? null, organizationId, st.waMessageId]
      );
      statusesUpdated += rowCount ?? 0;
    }

    return { inboundSaved, statusesUpdated };
  });
}
