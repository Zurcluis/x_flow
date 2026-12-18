import { ProductionView } from "./ProductionView";
import { listProductionCalendarLinks, listWorkOrders } from "@/server/production";
import { listTechnicians } from "@/server/calendar";
import { requireRole } from "@/server/auth";
import {
  canSeeFinancials,
  hasRole,
  MANAGEMENT_ROLES,
  SCHEDULING_ROLES,
} from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function ProductionPage() {
  const auth = await requireRole(SCHEDULING_ROLES);
  const showFinancials = canSeeFinancials(auth.role);
  const canManage = hasRole(auth.role, MANAGEMENT_ROLES);
  const [workOrders, calendarAppointments, technicians] = await Promise.all([
    listWorkOrders(auth.organizationId),
    listProductionCalendarLinks(auth.organizationId),
    listTechnicians(auth.organizationId),
  ]);

  const safeWorkOrders = showFinancials
    ? workOrders
    : workOrders.map((wo) => ({
        ...wo,
        agreedPriceWithVat: undefined,
        estimatedCostManual: undefined,
        estimatedTotalWithVat: undefined,
        estimatedTaxableBase: undefined,
        estimatedMarginAmount: undefined,
        depositPaidAmount: undefined,
      }));

  return (
    <ProductionView
      initialWorkOrders={safeWorkOrders}
      calendarAppointments={calendarAppointments}
      technicians={technicians}
      showFinancials={showFinancials}
      canManage={canManage}
    />
  );
}
