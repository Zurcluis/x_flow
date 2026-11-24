import { NextResponse } from "next/server";
import { verifyBackupToken } from "@/server/marketing/drive-token";
import { getSocialPostById } from "@/server/marketing/repository";
import {
  SOCIAL_FORMAT_LABELS,
  SOCIAL_PILLAR_LABELS,
  SOCIAL_STATUS_LABELS,
} from "@/domains/marketing/types";

const HEADERS: Record<string, string> = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
): Promise<NextResponse> {
  const { token } = await context.params;
  const payload = verifyBackupToken(token);
  if (!payload || payload.kind !== "manifest") {
    return new NextResponse("Not found", { status: 404, headers: HEADERS });
  }

  const post = await getSocialPostById(payload.orgId, payload.postId).catch(() => null);
  if (!post) {
    return new NextResponse("Not found", { status: 404, headers: HEADERS });
  }

  const manifest = {
    titulo: post.title,
    formato: SOCIAL_FORMAT_LABELS[post.format],
    pilar: SOCIAL_PILLAR_LABELS[post.pillar],
    estado: SOCIAL_STATUS_LABELS[post.status],
    dataAgendada: post.scheduledFor,
    hora: post.scheduledTime,
    veiculo: post.vehicleLabel,
    gancho: post.hook,
    legenda: post.caption,
    cta: post.cta,
    notas: post.scriptNotes,
    linkPublicado: post.publishedPermalink,
    imagens: post.mediaItems.map((media, index) => ({
      ordem: index + 1,
      descricao: media.alt,
    })),
    backupEm: new Date().toISOString(),
    plataforma: "X-Motion",
  };

  return new NextResponse(JSON.stringify(manifest, null, 2), {
    headers: {
      ...HEADERS,
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}
