import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WorkOrderDetailView } from "./WorkOrderDetailView";
import { getWorkOrderDetail } from "@/server/production";
import { listTechnicians } from "@/server/calendar";
import { requireRole } from "@/server/auth";
import {
  canSeeFinancials,
  hasRole,
  MANAGEMENT_ROLES,
  SCHEDULING_ROLES,
} from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function WorkOrderDetailPage({
  params,
}: {
  params: Promise<{ workOrderId: string }>;
}) {
  const auth = await requireRole(SCHEDULING_ROLES);
  const showFinancials = canSeeFinancials(auth.role);
  const canManage = hasRole(auth.role, MANAGEMENT_ROLES);
  const { workOrderId } = await params;
  const [detail, technicians] = await Promise.all([
    getWorkOrderDetail(auth.organizationId, workOrderId),
    listTechnicians(auth.organizationId),
  ]);

  if (!detail) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center gap-4">
        <h2 className="text-2xl font-bold text-[#f1ede5]">
          Ordem de trabalho não encontrada
        </h2>
        <Link href="/production">
          <Button variant="outline">
            <ArrowLeft className="h-4 w-4" />
            <span>Voltar ao quadro de produção</span>
          </Button>
        </Link>
      </div>
    );
  }

  const safeWorkOrder = showFinancials
    ? detail.workOrder
    : {
        ...detail.workOrder,
        agreedPriceWithVat: undefined,
        estimatedCostManual: undefined,
        estimatedTotalWithVat: undefined,
        estimatedTaxableBase: undefined,
        estimatedMarginAmount: undefined,
        depositPaidAmount: undefined,
      };

  const safeLinks = showFinancials
    ? detail.links
    : {
        ...detail.links,
        quote: detail.links.quote
          ? {
              ...detail.links.quote,
              totalWithVat: undefined,
              depositAmount: undefined,
            }
          : undefined,
        invoices: detail.links.invoices.map((inv) => ({
          ...inv,
          totalAmount: undefined,
        })),
      };

  const safeMaterialUsage = showFinancials
    ? detail.materialUsage
    : detail.materialUsage.map((u) => ({ ...u, costPerMeter: 0 }));

  return (
    <WorkOrderDetailView
      workOrder={safeWorkOrder}
      initialPhases={detail.phases}
      initialTimeEntries={detail.timeEntries}
      materialUsage={safeMaterialUsage}
      initialComments={detail.comments}
      panelSummary={detail.panelSummary}
      links={safeLinks}
      technicians={technicians}
      currentUserName={auth.name}
      currentUserProfileId={auth.profileId}
      showFinancials={showFinancials}
      canManage={canManage}
    />
  );
}
