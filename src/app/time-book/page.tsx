import { TimeBookView } from "./TimeBookView";
import {
  getWeeklyForecastForTimeBook,
  getWorkOrderPanelBoard,
  getWorkshopClockSummary,
  listTimeBookBenchmarks,
  listTrackableWorkOrders,
} from "@/server/timebook";
import { requireRole } from "@/server/auth";
import { canSeeFinancials, SCHEDULING_ROLES } from "@/lib/roles";

export const dynamic = "force-dynamic";

type TimeBookTab = "tracker" | "forecast" | "library";

export default async function TimeBookPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    workOrderId?: string;
    panel?: string;
    week?: string;
    model?: string;
    service?: string;
  }>;
}) {
  const auth = await requireRole(SCHEDULING_ROLES);
  const resolvedParams = await searchParams;

  const requestedWeek =
    typeof resolvedParams.week === "string" && /^\d{4}-\d{2}-\d{2}$/.test(resolvedParams.week)
      ? resolvedParams.week
      : undefined;

  const [models, workOrders, initialForecast, initialClock] = await Promise.all([
    listTimeBookBenchmarks(auth.organizationId),
    listTrackableWorkOrders(auth.organizationId),
    getWeeklyForecastForTimeBook(auth.organizationId, requestedWeek),
    getWorkshopClockSummary(auth.organizationId, auth.profileId),
  ]);

  const requestedId =
    typeof resolvedParams.workOrderId === "string" ? resolvedParams.workOrderId : "";
  const matchedOrder = requestedId
    ? workOrders.find(
        (wo) =>
          wo.id === requestedId ||
          wo.workOrderId === requestedId ||
          (wo.appointmentId !== null && `appt:${wo.appointmentId}` === requestedId)
      )
    : undefined;
  const targetWorkOrderId = (matchedOrder ?? workOrders[0])?.id ?? "";

  const initialBoard = targetWorkOrderId
    ? await getWorkOrderPanelBoard(auth.organizationId, targetWorkOrderId)
    : null;

  const rawTab = resolvedParams.tab;
  const initialTab: TimeBookTab | undefined =
    rawTab === "tracker" || rawTab === "forecast" || rawTab === "library"
      ? rawTab
      : undefined;

  return (
    <TimeBookView
      initialModels={models}
      canUseConfigurator={canSeeFinancials(auth.role)}
      workOrders={workOrders}
      initialBoard={initialBoard}
      initialForecast={initialForecast}
      initialClock={initialClock}
      initialTab={initialTab}
      initialPanelCode={typeof resolvedParams.panel === "string" ? resolvedParams.panel : undefined}
      initialModelId={typeof resolvedParams.model === "string" ? resolvedParams.model : undefined}
      initialServiceFilter={
        typeof resolvedParams.service === "string" ? resolvedParams.service : undefined
      }
    />
  );
}
