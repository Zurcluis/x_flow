import { ProductionView } from "./ProductionView";
import { listProductionCalendarLinks, listWorkOrders } from "@/server/production";
import { requireRole } from "@/server/auth";
import { canSeeFinancials, SCHEDULING_ROLES } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function ProductionPage() {
  const auth = await requireRole(SCHEDULING_ROLES);
  const showFinancials = canSeeFinancials(auth.role);
  const [workOrders, calendarAppointments] = await Promise.all([
    listWorkOrders(auth.organizationId),
    listProductionCalendarLinks(auth.organizationId),
  ]);

  const safeWorkOrders = showFinancials
    ? workOrders
    : workOrders.map((wo) => ({
        ...wo,
        estimatedTotalWithVat: undefined,
        estimatedTaxableBase: undefined,
        estimatedMarginAmount: undefined,
        depositPaidAmount: undefined,
      }));

  return (
    <ProductionView
      initialWorkOrders={safeWorkOrders}
      calendarAppointments={calendarAppointments}
      showFinancials={showFinancials}
    />
  );
}
