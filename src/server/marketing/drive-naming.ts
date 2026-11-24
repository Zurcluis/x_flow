import type { SocialPostRecord } from "@/domains/marketing/types";

export function slugifyTitle(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function extensionForMime(mime: string): string {
  const normalized = (mime || "").toLowerCase();
  if (normalized.includes("png")) return "png";
  if (normalized.includes("webp")) return "webp";
  if (normalized.includes("gif")) return "gif";
  if (normalized.includes("mp4")) return "mp4";
  if (normalized.includes("quicktime") || normalized.includes("mov")) return "mov";
  if (normalized.includes("webm")) return "webm";
  return "jpg";
}

export function buildBackupFolderName(post: SocialPostRecord): string {
  const dateSource = post.scheduledFor ?? post.createdAt.slice(0, 10);
  const day = dateSource.slice(8, 10) || "00";
  const month = dateSource.slice(5, 7) || "00";
  const slug = slugifyTitle(post.title) || "publicacao";
  return `${day}-${month} ${slug}`.slice(0, 90);
}
