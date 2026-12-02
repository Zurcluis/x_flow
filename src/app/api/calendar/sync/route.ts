import {
  civilDateKey,
  civilToday,
  workshopIsoFromWallTime,
} from "@/domains/calendar/datetime";
import { hasRole, SCHEDULING_ROLES } from "@/lib/roles";
import { getOptionalAuth } from "@/server/auth";
import { listAppointmentsBetween } from "@/server/calendar";
import { getCalendarSyncStatus, syncGoogleCalendar } from "@/server/calendar/sync";
import { listExternalCalendarEventsBetween } from "@/server/calendar/sync-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = await getOptionalAuth();
  if (!auth) {
    return Response.json({ ok: false, error: "Não autenticado." }, { status: 401 });
  }
  if (!hasRole(auth.role, SCHEDULING_ROLES)) {
    return Response.json({ ok: false, error: "Sem permissão." }, { status: 403 });
  }

  let body: { fullRescan?: boolean; pull?: boolean } = {};
  try {
    body = (await request.json()) as { fullRescan?: boolean; pull?: boolean };
  } catch {
    body = {};
  }

  const organizationId = auth.organizationId;
  const shouldSync = body.pull !== false;
  const report = shouldSync
    ? await syncGoogleCalendar(organizationId, { fullRescan: Boolean(body.fullRescan) })
    : null;

  const today = civilToday();
  const rangeStartDate = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 3, 1, 12)
  );
  const rangeEndDate = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 13, 1, 12)
  );
  const rangeStartIso = workshopIsoFromWallTime(civilDateKey(rangeStartDate), "00:00");
  const rangeEndIso = workshopIsoFromWallTime(civilDateKey(rangeEndDate), "00:00");
  const startBound = rangeStartIso ? new Date(rangeStartIso) : rangeStartDate;
  const endBound = rangeEndIso ? new Date(rangeEndIso) : rangeEndDate;

  const [appointments, externalEvents, syncStatus] = await Promise.all([
    listAppointmentsBetween(organizationId, startBound, endBound),
    listExternalCalendarEventsBetween(organizationId, startBound, endBound),
    getCalendarSyncStatus(organizationId),
  ]);

  return Response.json(
    {
      ok: report ? report.ok : true,
      report,
      appointments,
      externalEvents,
      syncStatus,
    },
    { status: 200, headers: { "cache-control": "no-store" } }
  );
}
