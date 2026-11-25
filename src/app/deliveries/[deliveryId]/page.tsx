import { notFound } from "next/navigation";
import { DeliveryDetailView } from "./DeliveryDetailView";
import { getDeliveryById } from "@/server/deliveries";
import { getInvoiceByWorkOrderId } from "@/server/finance";
import { requireRole } from "@/server/auth";
import { canSeeFinancials, SCHEDULING_ROLES } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function DeliveryDetailPage({
  params,
}: {
  params: Promise<{ deliveryId: string }>;
}) {
  const auth = await requireRole(SCHEDULING_ROLES);
  const showFinancials = canSeeFinancials(auth.role);
  const { deliveryId } = await params;
  const delivery = await getDeliveryById(auth.organizationId, deliveryId);

  if (!delivery) {
    notFound();
  }

  const safeDelivery = showFinancials
    ? delivery
    : {
        ...delivery,
        depositPaidAmount: undefined,
        serviceTotalAmount: undefined,
        remainingBalanceAmount: undefined,
        invoicePaymentStatus: undefined,
      };

  const linkedInvoice =
    showFinancials && delivery.workOrderId
      ? await getInvoiceByWorkOrderId(auth.organizationId, delivery.workOrderId)
      : null;

  return <DeliveryDetailView delivery={safeDelivery} linkedInvoice={linkedInvoice} />;
}
