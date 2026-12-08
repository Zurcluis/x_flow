import { getDb, waitForBootstrap } from "@/lib/db";
import { normalizeLeadService } from "@/domains/leads/rules";
import type { LeadItem } from "@/domains/leads/types";
import { upsertExternalLead } from "./repository";

const COMMERCIAL_KEYWORD_RE =
  /\b(ppf|wrap|car\s*wrap|vinil|color\s*ppf|or[çc]amento|pre[çc]o|valor|chrome\s*delete|pel[ií]cula|prote[çc][aã]o|mudar\s+de?\s*cor)\b/i;

export function hasCommercialLeadIntent(text: string | null | undefined): boolean {
  if (!text) return false;
  return COMMERCIAL_KEYWORD_RE.test(text);
}

export async function promoteInboxThreadToLead(
  organizationId: string,
  threadId: string,
  options?: { markThreadAsLead?: boolean }
): Promise<{ lead: LeadItem; inserted: boolean } | null> {
  const client = await getDb().connect();
  let row: Record<string, unknown> | undefined;

  try {
    await waitForBootstrap(client);
    await client.query("SELECT set_config('app.current_organization_id', $1, true)", [
      organizationId,
    ]);

    const { rows } = await client.query<Record<string, unknown>>(
      `SELECT id, channel, participant_name, participant_handle, subject, snippet,
              category, last_message_at, last_inbound_at, linked_customer_id,
              ai_summary, ai_extracted_vehicle, ai_extracted_service
       FROM inbox_threads
       WHERE organization_id = $1 AND id = $2
       LIMIT 1`,
      [organizationId, threadId]
    );
    row = rows[0];
    if (!row) return null;

    if (options?.markThreadAsLead && row.category !== "lead") {
      await client.query(
        `UPDATE inbox_threads SET category = 'lead', updated_at = NOW()
         WHERE organization_id = $1 AND id = $2`,
        [organizationId, threadId]
      );
    }
  } finally {
    client.release();
  }

  const channel = String(row.channel) === "gmail" ? "gmail" : "instagram_dm";
  const handle = row.participant_handle ? String(row.participant_handle).trim() : "";
  const contactName =
    (row.participant_name ? String(row.participant_name).trim() : "") ||
    handle ||
    (channel === "instagram_dm" ? "Contacto Instagram" : "Contacto Email");
  const contactEmail =
    channel === "gmail" && handle.includes("@") ? handle : undefined;
  const extractedVehicle = row.ai_extracted_vehicle
    ? String(row.ai_extracted_vehicle).trim()
    : "";
  const extractedService = row.ai_extracted_service
    ? String(row.ai_extracted_service).trim()
    : "";
  const message = [row.subject, row.ai_summary || row.snippet]
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .map((v) => v.trim())
    .join(" — ");

  const qualificationAnswers: Record<string, string> = {
    canal: channel === "instagram_dm" ? "Instagram Direct" : "Email (Gmail)",
  };
  if (handle && channel === "instagram_dm") {
    qualificationAnswers.instagram = handle;
  }
  if (extractedVehicle) {
    qualificationAnswers.viatura_detetada = extractedVehicle;
  }
  if (extractedService) {
    qualificationAnswers.servico_detetado = extractedService;
  }

  const leadCreatedAtRaw = row.last_inbound_at || row.last_message_at;
  const leadCreatedAt =
    leadCreatedAtRaw instanceof Date
      ? leadCreatedAtRaw.toISOString()
      : leadCreatedAtRaw
      ? String(leadCreatedAtRaw)
      : undefined;

  const result = await upsertExternalLead(organizationId, {
    sourceChannel: channel,
    externalLeadId: String(row.id),
    inboxThreadId: String(row.id),
    platform: channel === "instagram_dm" ? "ig" : "email",
    vehicleText: extractedVehicle,
    serviceRequested: normalizeLeadService(extractedService || message),
    urgencyWindow: "unknown",
    qualificationAnswers,
    contactName,
    contactEmail,
    message: message || undefined,
    leadCreatedAt,
  });

  if (row.linked_customer_id && !result.lead.convertedCustomerId) {
    const linkClient = await getDb().connect();
    try {
      await waitForBootstrap(linkClient);
      await linkClient.query(
        "SELECT set_config('app.current_organization_id', $1, true)",
        [organizationId]
      );
      await linkClient.query(
        `UPDATE leads
         SET converted_customer_id = COALESCE(converted_customer_id, $1),
             updated_at = NOW()
         WHERE organization_id = $2 AND id = $3`,
        [String(row.linked_customer_id), organizationId, result.lead.id]
      );
    } finally {
      linkClient.release();
    }
  }

  return result;
}

export async function syncQualifiedInboxLeads(
  organizationId: string,
  limit = 40
): Promise<{ checked: number; inserted: number }> {
  const client = await getDb().connect();
  let rows: Array<Record<string, unknown>> = [];

  try {
    await waitForBootstrap(client);
    await client.query("SELECT set_config('app.current_organization_id', $1, true)", [
      organizationId,
    ]);
    const res = await client.query<Record<string, unknown>>(
      `SELECT id, category, subject, snippet, ai_summary
       FROM inbox_threads
       WHERE organization_id = $1
         AND status <> 'archived'
         AND channel IN ('instagram', 'gmail')
       ORDER BY last_message_at DESC
       LIMIT $2`,
      [organizationId, limit]
    );
    rows = res.rows;
  } finally {
    client.release();
  }

  let inserted = 0;
  for (const r of rows) {
    const isClassifiedLead = r.category === "lead";
    const text = [r.subject, r.ai_summary, r.snippet].filter(Boolean).join(" ");
    if (!isClassifiedLead && !hasCommercialLeadIntent(text)) {
      continue;
    }

    const res = await promoteInboxThreadToLead(organizationId, String(r.id), {
      markThreadAsLead: !isClassifiedLead,
    }).catch(() => null);
    if (res?.inserted) inserted += 1;
  }

  return { checked: rows.length, inserted };
}
