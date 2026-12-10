import { ProductionView } from "./ProductionView";
import { listProductionCalendarLinks, listWorkOrders } from "@/server/production";
import { requireRole } from "@/server/auth";
import { SCHEDULING_ROLES } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function ProductionPage() {
  const auth = await requireRole(SCHEDULING_ROLES);
  const [workOrders, calendarAppointments] = await Promise.all([
    listWorkOrders(auth.organizationId),
    listProductionCalendarLinks(auth.organizationId),
  ]);

  return (
    <ProductionView
      initialWorkOrders={workOrders}
      calendarAppointments={calendarAppointments}
    />
  );
}
