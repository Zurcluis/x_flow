import { MyDayView } from "./MyDayView";
import { getMyDayData } from "@/server/myday";
import { getWorkshopClockSummary } from "@/server/timebook";
import { requireRole } from "@/server/auth";
import { SCHEDULING_ROLES } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function MyDayPage() {
  const auth = await requireRole(SCHEDULING_ROLES);
  const [data, initialClock] = await Promise.all([
    getMyDayData(auth.organizationId, auth.profileId, auth.name),
    getWorkshopClockSummary(auth.organizationId, auth.profileId),
  ]);

  return <MyDayView data={data} initialClock={initialClock} />;
}
