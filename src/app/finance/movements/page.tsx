import { MovementsView } from "./MovementsView";
import { requireRole } from "@/server/auth";
import { FINANCIAL_ROLES } from "@/lib/roles";
import {
  ensureDefaultCategories,
  listBankAccounts,
  listCategories,
  listTransactions,
} from "@/server/treasury";
import { MOVEMENTS_PAGE_SIZE } from "@/domains/finance/types";
import { listCustomers } from "@/server/customers";
import { listVehicles } from "@/server/vehicles";
import { listAppointmentsBetween } from "@/server/calendar";
import {
  civilDateKey,
  civilToday,
  workshopIsoFromWallTime,
} from "@/domains/calendar/datetime";

export const dynamic = "force-dynamic";

export default async function MovementsPage({
  searchParams,
}: {
  searchParams: Promise<{ anulados?: string }>;
}) {
  const auth = await requireRole(FINANCIAL_ROLES);
  const organizationId = auth.organizationId;
  await ensureDefaultCategories(organizationId);

  const params = await searchParams;
  const includeVoided = params.anulados === "1";

  const today = civilToday();
  const startDate = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 3, 1, 12));
  const endDate = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 2, 1, 12));
  const startIso = workshopIsoFromWallTime(civilDateKey(startDate), "00:00");
  const endIso = workshopIsoFromWallTime(civilDateKey(endDate), "00:00");

  const [transactions, categories, accounts, customers, vehicles, appointments] = await Promise.all([
    listTransactions(organizationId, { limit: MOVEMENTS_PAGE_SIZE, includeVoided }),
    listCategories(organizationId, { includeInactive: true }),
    listBankAccounts(organizationId),
    listCustomers(organizationId, { includeFinancials: false }),
    listVehicles(organizationId),
    listAppointmentsBetween(
      organizationId,
      startIso ? new Date(startIso) : startDate,
      endIso ? new Date(endIso) : endDate
    ),
  ]);

  return (
    <MovementsView
      initialTransactions={transactions}
      includeVoided={includeVoided}
      categories={categories}
      accounts={accounts}
      customers={customers.map((c) => ({ id: c.id, name: c.name }))}
      vehicles={vehicles.map((v) => ({
        id: v.id,
        label: `${v.make} ${v.model} (${v.plateDisplay})`,
        customerId: v.currentOwner?.customerId ?? null,
      }))}
      appointments={appointments
        .filter((a) => a.status !== "cancelled" && a.status !== "no_show")
        .map((a) => ({
          id: a.id,
          date: a.date,
          serviceTitle: a.serviceTitle,
          status: a.status,
          customerId: a.customerId,
          customerName: a.customerName,
          vehicleId: a.vehicleId,
          vehicleLabel: a.vehiclePlate
            ? `${a.vehicleModel} (${a.vehiclePlate})`
            : "Sem viatura",
        }))}
    />
  );
}
