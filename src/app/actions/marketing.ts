"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { MarketingValidationError } from "@/domains/marketing/rules";
import type {
  SocialFormat,
  SocialHighlightItem,
  SocialInstagramProfile,
  SocialInstagramPublishedPost,
  SocialPillar,
  SocialPostDriveBackupResult,
  SocialPostRecord,
} from "@/domains/marketing/types";
import { MANAGEMENT_ROLES } from "@/lib/roles";
import { requireRole } from "@/server/auth";
import { consumeAiRateLimit } from "@/server/ai/rate-limit";
import { draftSocialPostWithAi } from "@/server/marketing/ai";
import { fetchLiveInstagramSnapshot } from "@/server/marketing/composio-instagram";
import { backupSocialPostToDrive } from "@/server/marketing/composio-drive";
import { signBackupToken } from "@/server/marketing/drive-token";
import {
  createSocialPost,
  deleteSocialPost,
  getSocialPostById,
  importDecember2026Plan,
  moveSocialPostGridPosition,
  recordInstagramSyncError,
  saveInstagramSyncSnapshot,
  updateSimulatedInstagramProfile,
  updateSocialPost,
} from "@/server/marketing/repository";

function formatActionError(error: unknown, fallback: string): string {
  if (error instanceof MarketingValidationError) return error.message;
  console.error("[marketing]", error);
  return fallback;
}

function isLocalUrl(value: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(value);
}

async function getBackupBaseUrl(): Promise<string | null> {
  const configured = (
    process.env.MARKETING_BACKUP_PUBLIC_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    ""
  ).replace(/\/+$/, "");
  if (configured && !isLocalUrl(configured)) return configured;

  try {
    const requestHeaders = await headers();
    const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
    const proto = requestHeaders.get("x-forwarded-proto") ?? "https";
    if (host) {
      const origin = `${proto}://${host}`;
      if (!isLocalUrl(origin)) return origin;
    }
  } catch {
    // headers() indisponível fora de um request.
  }
  return null;
}

async function performDriveBackup(
  organizationId: string,
  post: SocialPostRecord
): Promise<
  { ok: true; backup: SocialPostDriveBackupResult } | { ok: false; error: string }
> {
  const apiKey = process.env.COMPOSIO_API_KEY?.trim();
  if (!apiKey) {
    return { ok: false, error: "Composio não configurado (COMPOSIO_API_KEY em falta)." };
  }
  if (post.mediaItems.length === 0) {
    return { ok: false, error: "A publicação não tem imagens para backup." };
  }

  const base = await getBackupBaseUrl();
  if (!base) {
    return {
      ok: false,
      error:
        "URL pública não configurada. Define MARKETING_BACKUP_PUBLIC_URL (ou NEXT_PUBLIC_APP_URL) com o domínio público da app.",
    };
  }

  try {
    const media = post.mediaItems.map((item, index) => ({
      url: `${base}/api/marketing/media/${signBackupToken({
        kind: "media",
        orgId: organizationId,
        postId: post.id,
        index,
      })}`,
      mimeType: item.mimeType || "image/jpeg",
    }));
    const manifestUrl = `${base}/api/marketing/manifest/${signBackupToken({
      kind: "manifest",
      orgId: organizationId,
      postId: post.id,
    })}`;
    const backup = await backupSocialPostToDrive({ apiKey, post, media, manifestUrl });
    return { ok: true, backup };
  } catch (error) {
    console.error("[marketing:drive]", error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Erro ao fazer backup para o Drive.",
    };
  }
}


export async function syncMarketingInstagramAction(): Promise<
  | {
      ok: true;
      profile: SocialInstagramProfile;
      publishedPosts: SocialInstagramPublishedPost[];
    }
  | { ok: false; error: string }
> {
  const auth = await requireRole(MANAGEMENT_ROLES);
  try {
    const snapshot = await fetchLiveInstagramSnapshot();
    const saved = await saveInstagramSyncSnapshot(
      auth.organizationId,
      snapshot.profile,
      snapshot.media
    );
    revalidatePath("/marketing");
    return {
      ok: true,
      profile: saved.profile,
      publishedPosts: saved.publishedPosts,
    };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Não foi possível sincronizar o Instagram neste momento.";
    await recordInstagramSyncError(auth.organizationId, message).catch(() => undefined);
    return { ok: false, error: message };
  }
}

export async function updateSimulatedProfileAction(input: {
  simulatedName: string;
  simulatedBio: string;
  simulatedWebsite: string;
  highlights: SocialHighlightItem[];
}): Promise<{ ok: true; profile: SocialInstagramProfile } | { ok: false; error: string }> {
  const auth = await requireRole(MANAGEMENT_ROLES);
  try {
    const profile = await updateSimulatedInstagramProfile(auth.organizationId, input);
    revalidatePath("/marketing");
    return { ok: true, profile };
  } catch (error) {
    return { ok: false, error: formatActionError(error, "Erro ao guardar perfil simulado.") };
  }
}

export async function createSocialPostAction(
  input: Record<string, unknown>
): Promise<
  | { ok: true; post: SocialPostRecord; backup?: SocialPostDriveBackupResult; backupError?: string }
  | { ok: false; error: string }
> {
  const auth = await requireRole(MANAGEMENT_ROLES);
  try {
    const post = await createSocialPost(auth.organizationId, auth.profileId, input);
    let backup: SocialPostDriveBackupResult | undefined;
    let backupError: string | undefined;
    if (post.status === "published" && post.mediaItems.length > 0) {
      const outcome = await performDriveBackup(auth.organizationId, post);
      if (outcome.ok) backup = outcome.backup;
      else backupError = outcome.error;
    }
    revalidatePath("/marketing");
    return { ok: true, post, backup, backupError };
  } catch (error) {
    return { ok: false, error: formatActionError(error, "Erro ao criar publicação.") };
  }
}

export async function updateSocialPostAction(
  postId: string,
  input: Record<string, unknown>
): Promise<
  | { ok: true; post: SocialPostRecord; backup?: SocialPostDriveBackupResult; backupError?: string }
  | { ok: false; error: string }
> {
  const auth = await requireRole(MANAGEMENT_ROLES);
  try {
    const post = await updateSocialPost(auth.organizationId, postId, input);
    if (!post) {
      return { ok: false, error: "Publicação não encontrada." };
    }
    let backup: SocialPostDriveBackupResult | undefined;
    let backupError: string | undefined;
    if (post.status === "published" && post.mediaItems.length > 0) {
      const outcome = await performDriveBackup(auth.organizationId, post);
      if (outcome.ok) backup = outcome.backup;
      else backupError = outcome.error;
    }
    revalidatePath("/marketing");
    return { ok: true, post, backup, backupError };
  } catch (error) {
    return { ok: false, error: formatActionError(error, "Erro ao atualizar publicação.") };
  }
}

export async function backupSocialPostToDriveAction(
  postId: string
): Promise<
  | { ok: true; backup: SocialPostDriveBackupResult }
  | { ok: false; error: string }
> {
  const auth = await requireRole(MANAGEMENT_ROLES);
  const post = await getSocialPostById(auth.organizationId, postId);
  if (!post) {
    return { ok: false, error: "Publicação não encontrada." };
  }
  const outcome = await performDriveBackup(auth.organizationId, post);
  if (!outcome.ok) {
    return { ok: false, error: outcome.error };
  }
  revalidatePath("/marketing");
  return { ok: true, backup: outcome.backup };
}

export async function deleteSocialPostAction(
  postId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await requireRole(MANAGEMENT_ROLES);
  try {
    const deleted = await deleteSocialPost(auth.organizationId, postId);
    if (!deleted) {
      return { ok: false, error: "Publicação não encontrada." };
    }
    revalidatePath("/marketing");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: formatActionError(error, "Erro ao remover publicação.") };
  }
}

export async function moveSocialPostGridOrderAction(
  postId: string,
  direction: "earlier" | "later"
): Promise<{ ok: true; posts: SocialPostRecord[] } | { ok: false; error: string }> {
  const auth = await requireRole(MANAGEMENT_ROLES);
  try {
    const posts = await moveSocialPostGridPosition(auth.organizationId, postId, direction);
    revalidatePath("/marketing");
    return { ok: true, posts };
  } catch (error) {
    return { ok: false, error: formatActionError(error, "Erro ao reordenar grelha.") };
  }
}

export async function importDecemberPlanAction(): Promise<
  { ok: true; insertedCount: number; posts: SocialPostRecord[] } | { ok: false; error: string }
> {
  const auth = await requireRole(MANAGEMENT_ROLES);
  try {
    const result = await importDecember2026Plan(auth.organizationId, auth.profileId);
    revalidatePath("/marketing");
    return { ok: true, insertedCount: result.insertedCount, posts: result.posts };
  } catch (error) {
    return { ok: false, error: formatActionError(error, "Erro ao importar plano de dezembro.") };
  }
}

export async function draftSocialPostAiAction(input: {
  title: string;
  format: SocialFormat;
  pillar: SocialPillar;
  vehicleLabel?: string | null;
  existingHook?: string;
  existingCaption?: string;
}): Promise<
  | { ok: true; hook: string; caption: string; cta: string; scriptNotes: string }
  | { ok: false; error: string }
> {
  const auth = await requireRole(MANAGEMENT_ROLES);
  const rate = consumeAiRateLimit(`marketing-draft:${auth.profileId}`, 15, 60_000);
  if (!rate.ok) {
    return { ok: false, error: "Demasiados pedidos à IA. Aguarda um pouco e tenta novamente." };
  }
  try {
    if (!input.title.trim()) {
      return { ok: false, error: "Indica primeiro um título ou tema." };
    }
    const draft = await draftSocialPostWithAi(input);
    if (!draft) {
      return { ok: false, error: "Assistente X-Flow AI indisponível neste momento." };
    }
    return { ok: true, ...draft };
  } catch (error) {
    return { ok: false, error: formatActionError(error, "Erro ao gerar sugestão com IA.") };
  }
}
