import { isAuthorizedCronRequest } from "@/domains/inbox/cron";
import { runMuseEmailSync } from "@/server/muse/bridge";
import { getPrimaryOrganizationId } from "@/server/org";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function json(body: unknown, status: number) {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

async function handleCronSync(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return json({ ok: false, error: "CRON_SECRET não configurado." }, 503);
  }

  if (!isAuthorizedCronRequest(request.headers.get("authorization"), secret)) {
    return json({ ok: false, error: "Não autorizado." }, 401);
  }

  try {
    const organizationId = await getPrimaryOrganizationId();
    const report = await runMuseEmailSync(organizationId, { trigger: "cron" });
    return json({ ok: report.ok, report }, report.ok ? 200 : 207);
  } catch (error) {
    console.error(
      "[cron/muse-sync] falha:",
      error instanceof Error ? error.message : "erro desconhecido"
    );
    return json({ ok: false, error: "Erro interno ao sincronizar ponte Muse." }, 500);
  }
}

export async function GET(request: Request) {
  return handleCronSync(request);
}

export async function POST(request: Request) {
  return handleCronSync(request);
}
