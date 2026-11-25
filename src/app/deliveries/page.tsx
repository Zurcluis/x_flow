import { DeliveriesView } from "./DeliveriesView";
import { listDeliveries } from "@/server/deliveries";
import { requireRole } from "@/server/auth";
import { canSeeFinancials, SCHEDULING_ROLES } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function DeliveriesPage() {
  const auth = await requireRole(SCHEDULING_ROLES);
  const showFinancials = canSeeFinancials(auth.role);
  const deliveries = (await listDeliveries(auth.organizationId)).map((d) =>
    showFinancials
      ? d
      : {
          ...d,
          depositPaidAmount: undefined,
          serviceTotalAmount: undefined,
          remainingBalanceAmount: undefined,
          invoicePaymentStatus: undefined,
        }
  );

  return <DeliveriesView initialDeliveries={deliveries} />;
}
