import type { Metadata } from "next";
import { CheckinReportView } from "./CheckinReportView";
import { getCheckinByToken } from "@/server/checkins";
import { requirePublicToken } from "@/server/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
};

export default async function PublicCheckinReportPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  await requirePublicToken("checkin", token);
  const checkin = await getCheckinByToken(token);

  const publicCheckin = checkin
    ? {
        ...checkin,
        customerPhone: "",
        belongings: [],
        customerId: "",
        vehicleId: "",
        quoteId: undefined,
        appointmentId: undefined,
        organizationId: "",
      }
    : null;

  return <CheckinReportView checkin={publicCheckin} />;
}
