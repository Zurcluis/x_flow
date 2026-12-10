import { MANAGEMENT_ROLES } from "@/lib/roles";
import { requireRole } from "@/server/auth";
import {
  listLeadActivities,
  listLeadsOverview,
} from "@/server/leads/repository";
import { LeadsCenterView } from "./LeadsCenterView";

export const dynamic = "force-dynamic";

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireRole(MANAGEMENT_ROLES);
  const sp = await searchParams;
  const requestedLeadId = typeof sp.lead === "string" ? sp.lead : undefined;

  const overview = await listLeadsOverview(auth.organizationId, { limit: 200 });
  const initialLeadId =
    (requestedLeadId && overview.leads.some((l) => l.id === requestedLeadId)
      ? requestedLeadId
      : overview.leads[0]?.id) ?? null;

  const initialActivities = initialLeadId
    ? await listLeadActivities(auth.organizationId, initialLeadId)
    : [];

  const nowMs = Date.now();
  const metaSources = overview.sources.filter((s) => s.provider === "meta_lead_ads" && s.status === "active");
  const autoSyncNeeded =
    metaSources.length === 0 ||
    metaSources.some(
      (s) => !s.lastSyncedAt || nowMs - Date.parse(s.lastSyncedAt) > 2 * 60 * 1000
    );

  return (
    <LeadsCenterView
      initialLeads={overview.leads}
      initialSources={overview.sources}
      initialSummary={overview.summary}
      initialRecentQuotes={overview.recentQuotes}
      initialSelectedLeadId={initialLeadId}
      initialActivities={initialActivities}
      autoSyncNeeded={autoSyncNeeded}
    />
  );
}
