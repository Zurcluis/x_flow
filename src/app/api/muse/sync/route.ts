import { getOptionalAuth } from "@/server/auth";
import { canManageSettings } from "@/lib/roles";
import { listMuseEmailLogs, runMuseEmailSync } from "@/server/muse/bridge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = await getOptionalAuth();
  if (!auth) {
    return Response.json({ ok: false, error: "Não autenticado." }, { status: 401 });
  }
  if (!canManageSettings(auth.role)) {
    return Response.json({ ok: false, error: "Sem permissão." }, { status: 403 });
  }

  let body: { forceBriefing?: boolean } = {};
  try {
    body = (await request.json()) as { forceBriefing?: boolean };
  } catch {
    body = {};
  }

  try {
    const report = await runMuseEmailSync(auth.organizationId, {
      trigger: "manual",
      forceBriefing: Boolean(body.forceBriefing),
    });
    const logs = await listMuseEmailLogs(auth.organizationId, 15).catch(() => []);
    return Response.json({ ok: true, report, logs });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Erro interno ao sincronizar ponte Muse.";
    console.error("[api/muse/sync] falha:", message);
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
