import { NextResponse } from "next/server";
import { getWebsiteCms, resolveAssetUrlsForOrigin } from "@/server/website-cms/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function resolvePublicOrigin(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");

  const fwdHost = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const fwdProto = request.headers.get("x-forwarded-proto") ?? "https";
  if (fwdHost) return `${fwdProto}://${fwdHost}`;

  return new URL(request.url).origin;
}

export async function GET(request: Request) {
  try {
    const envelope = await getWebsiteCms();
    const origin = resolvePublicOrigin(request);
    const document = resolveAssetUrlsForOrigin(envelope.document, origin);

    return NextResponse.json(
      {
        ok: true,
        document,
        version: envelope.version,
        updatedAt: envelope.updatedAt,
      },
      {
        headers: {
          "cache-control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("[api/site/content]", error);
    return NextResponse.json(
      { ok: false, error: "Não foi possível carregar a configuração do site." },
      { status: 500 }
    );
  }
}
