import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { verifyBackupToken } from "@/server/marketing/drive-token";
import { getSocialPostById } from "@/server/marketing/repository";

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
};

const BASE_HEADERS: Record<string, string> = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
};

function notFound(): NextResponse {
  return new NextResponse("Not found", { status: 404, headers: BASE_HEADERS });
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
): Promise<NextResponse> {
  const { token } = await context.params;
  const payload = verifyBackupToken(token);
  if (!payload || payload.kind !== "media") return notFound();

  const post = await getSocialPostById(payload.orgId, payload.postId).catch(() => null);
  const item = post?.mediaItems[payload.index];
  if (!item) return notFound();

  const url = (item.dataUrl ?? "").trim();

  if (url.startsWith("data:")) {
    const match = /^data:([^;,]+)?(;base64)?,([\s\S]*)$/.exec(url);
    if (!match) return notFound();
    const mime = match[1] || item.mimeType || "application/octet-stream";
    const isBase64 = Boolean(match[2]);
    const bytes = isBase64
      ? Buffer.from(match[3], "base64")
      : Buffer.from(decodeURIComponent(match[3]), "utf8");
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        ...BASE_HEADERS,
        "Content-Type": mime,
        "Content-Length": String(bytes.length),
      },
    });
  }

  if (/^https?:\/\//i.test(url)) {
    return NextResponse.redirect(url, 307);
  }

  const rel = url.split(/[?#]/)[0];
  if (!rel.startsWith("/conteudos/")) return notFound();

  const publicDir = path.join(process.cwd(), "public");
  const conteudosDir = path.join(publicDir, "conteudos");
  const absolutePath = path.resolve(publicDir, `.${rel}`);
  if (absolutePath !== conteudosDir && !absolutePath.startsWith(conteudosDir + path.sep)) {
    return notFound();
  }

  const buffer = await readFile(absolutePath).catch(() => null);
  if (!buffer) return notFound();

  const ext = path.extname(absolutePath).toLowerCase();
  const mime = MIME_BY_EXT[ext] ?? item.mimeType ?? "application/octet-stream";
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      ...BASE_HEADERS,
      "Content-Type": mime,
      "Content-Length": String(buffer.length),
    },
  });
}
