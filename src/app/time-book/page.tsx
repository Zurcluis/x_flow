import { TimeBookView } from "./TimeBookView";
import {
  getWorkOrderPanelBoard,
  listTimeBookBenchmarks,
  listTrackableWorkOrders,
} from "@/server/timebook";
import { requireRole } from "@/server/auth";
import { canSeeFinancials, SCHEDULING_ROLES } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function TimeBookPage({
  searchParams,
}: {
  searchParams: Promise<{ workOrderId?: string }>;
}) {
  const auth = await requireRole(SCHEDULING_ROLES);
  const resolvedParams = await searchParams;

  const [models, workOrders] = await Promise.all([
    listTimeBookBenchmarks(auth.organizationId),
    listTrackableWorkOrders(auth.organizationId),
  ]);

  const requestedId =
    typeof resolvedParams.workOrderId === "string" ? resolvedParams.workOrderId : "";
  const targetWorkOrderId =
    (requestedId && workOrders.some((wo) => wo.id === requestedId)
      ? requestedId
      : workOrders[0]?.id) ?? "";

  const initialBoard = targetWorkOrderId
    ? await getWorkOrderPanelBoard(auth.organizationId, targetWorkOrderId)
    : null;

  return (
    <TimeBookView
      initialModels={models}
      canUseConfigurator={canSeeFinancials(auth.role)}
      workOrders={workOrders}
      initialBoard={initialBoard}
    />
  );
}
