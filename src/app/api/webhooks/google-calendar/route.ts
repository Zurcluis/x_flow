import { getPrimaryOrganizationId } from "@/server/org";
import { syncGoogleCalendar } from "@/server/calendar/sync";
import { verifyOrganizationWatchChannel } from "@/server/calendar/sync-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const channelId = request.headers.get("x-goog-channel-id")?.trim() ?? "";
  const channelToken = request.headers.get("x-goog-channel-token")?.trim() ?? "";
  const resourceState = request.headers.get("x-goog-resource-state")?.trim() ?? "";

  if (!channelId || !channelToken) {
    return Response.json({ ok: false, error: "Headers do canal em falta." }, { status: 400 });
  }

  try {
    const organizationId = await getPrimaryOrganizationId();
    const valid = await verifyOrganizationWatchChannel(organizationId, channelId, channelToken);
    if (!valid) {
      return Response.json({ ok: false, error: "Canal não autorizado." }, { status: 401 });
    }

    if (resourceState === "sync") {
      return Response.json({ ok: true, handshake: true }, { status: 200 });
    }

    const report = await syncGoogleCalendar(organizationId);
    return Response.json({ ok: report.ok, report }, { status: 200 });
  } catch (err) {
    console.error(
      "[webhooks/google-calendar] erro:",
      err instanceof Error ? err.message : "erro desconhecido"
    );
    return Response.json({ ok: false, error: "Erro interno no webhook." }, { status: 500 });
  }
}
