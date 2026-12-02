import { CalendarEngine } from "@/components/xflow/calendar/CalendarEngine";
import { listBays, listAppointmentsBetween, listTechnicians } from "@/server/calendar";
import { getCalendarSyncStatus } from "@/server/calendar/sync";
import { listExternalCalendarEventsBetween } from "@/server/calendar/sync-repository";
import { listVehicles } from "@/server/vehicles";
import { listCustomers } from "@/server/customers";
import { shouldAutoSyncCalendar } from "@/domains/calendar/google-sync";
import {
  civilDateKey,
  civilToday,
  workshopIsoFromWallTime,
} from "@/domains/calendar/datetime";
import { requireRole } from "@/server/auth";
import { canSeeFinancials, hasRole, MANAGEMENT_ROLES, SCHEDULING_ROLES } from "@/lib/roles";
import {
  ensureDefaultCategories,
  listAppointmentIncomeTotals,
  listBankAccounts,
  listCategories,
} from "@/server/treasury";

export const dynamic = "force-dynamic";

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ nova?: string; vehicleId?: string }>;
}) {
  const auth = await requireRole(SCHEDULING_ROLES);
  const organizationId = auth.organizationId;
  const params = await searchParams;
  const initialCreate =
    params.nova === "1"
      ? { vehicleId: typeof params.vehicleId === "string" ? params.vehicleId : undefined }
      : undefined;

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

  const canManageFinance = canSeeFinancials(auth.role);
  if (canManageFinance) {
    await ensureDefaultCategories(organizationId);
  }

  const [
    bays,
    technicians,
    vehicles,
    customers,
    appointments,
    externalEvents,
    syncStatus,
    financeAccounts,
    financeCategories,
    appointmentIncomeById,
  ] = await Promise.all([
    listBays(organizationId),
    listTechnicians(organizationId),
    listVehicles(organizationId),
    listCustomers(organizationId, { includeFinancials: false }),
    listAppointmentsBetween(organizationId, startBound, endBound),
    listExternalCalendarEventsBetween(organizationId, startBound, endBound),
    getCalendarSyncStatus(organizationId),
    canManageFinance ? listBankAccounts(organizationId) : Promise.resolve([]),
    canManageFinance ? listCategories(organizationId) : Promise.resolve([]),
    canManageFinance ? listAppointmentIncomeTotals(organizationId) : Promise.resolve({}),
  ]);

  const autoSyncNeeded =
    syncStatus.connected && shouldAutoSyncCalendar(syncStatus.lastSyncedAt);

  return (
    <div className="flex flex-col gap-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.04]">
        <div className="flex flex-col">
          <span className="text-xs font-medium text-[#a9adae]">
            Planeamento Operacional & Baias
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-[#f1ede5]">
            Agenda & Capacidade da Oficina
          </h1>
        </div>
        <p className="text-xs text-[#8a9092] max-w-sm">
          Horários em hora de Lisboa. Sincronizado com Google Calendar — arrasta marcações para reorganizar o dia.
        </p>
      </div>

      <CalendarEngine
        initialAppointments={appointments}
        initialExternalEvents={externalEvents}
        initialSyncStatus={syncStatus}
        autoSyncNeeded={autoSyncNeeded}
        bays={bays}
        technicians={technicians}
        initialCreate={initialCreate}
        canManageBays={hasRole(auth.role, MANAGEMENT_ROLES)}
        canManageFinance={canManageFinance}
        financeAccounts={financeAccounts}
        financeCategories={financeCategories}
        appointmentIncomeById={appointmentIncomeById}
        customers={customers.map((c) => ({
          id: c.id,
          name: c.name,
        }))}
        vehicles={vehicles.map((v) => ({
          id: v.id,
          label: `${v.make} ${v.model} (${v.plateDisplay})`,
          customerId: v.currentOwner?.customerId ?? null,
          customerName: v.currentOwner?.customerName ?? null,
        }))}
      />
    </div>
  );
}
