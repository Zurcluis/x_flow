"use server";

import { revalidatePath } from "next/cache";
import { WebsiteCmsValidationError } from "@/domains/website-cms/validation";
import {
  WEBSITE_PROJECT_CATEGORIES,
  type WebsiteCmsAssetSummary,
  type WebsiteCmsEnvelope,
  type WebsiteProjectCategory,
} from "@/domains/website-cms/types";
import { MANAGEMENT_ROLES } from "@/lib/roles";
import { publicSiteUrl } from "@/lib/site-link";
import { consumeAiRateLimit } from "@/server/ai/rate-limit";
import { requireRole } from "@/server/auth";
import {
  generateWebsiteProjectCopy,
  type GeneratedWebsiteProjectCopy,
} from "@/server/website-cms/ai";
import {
  createWebsiteCmsAsset,
  deleteWebsiteCmsAsset,
  resetWebsiteCms,
  saveWebsiteCms,
} from "@/server/website-cms/repository";

function formatError(error: unknown, fallback: string): string {
  if (error instanceof WebsiteCmsValidationError) return error.message;
  console.error("[website-cms]", error);
  return fallback;
}

async function pingPublicSiteRevalidate(): Promise<{ triggered: boolean }> {
  const secret = process.env.XFLOW_SITE_SECRET?.trim();
  const base = publicSiteUrl;
  if (!base || !secret) return { triggered: false };

  try {
    const res = await fetch(`${base}/api/revalidate`, {
      method: "POST",
      headers: {
        "x-xflow-site-secret": secret,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    return { triggered: res.ok };
  } catch {
    return { triggered: false };
  }
}

export async function saveWebsiteCmsAction(
  rawDocument: unknown
): Promise<
  | { ok: true; envelope: WebsiteCmsEnvelope; siteRevalidated: boolean }
  | { ok: false; error: string }
> {
  try {
    const auth = await requireRole(MANAGEMENT_ROLES);
    const envelope = await saveWebsiteCms(
      auth.organizationId,
      auth.profileId,
      rawDocument
    );
    const reval = await pingPublicSiteRevalidate();
    revalidatePath("/website");
    return { ok: true, envelope, siteRevalidated: reval.triggered };
  } catch (error) {
    return {
      ok: false,
      error: formatError(error, "Não foi possível guardar as alterações do site."),
    };
  }
}

export async function resetWebsiteCmsAction(): Promise<
  | { ok: true; envelope: WebsiteCmsEnvelope; siteRevalidated: boolean }
  | { ok: false; error: string }
> {
  try {
    const auth = await requireRole(MANAGEMENT_ROLES);
    const envelope = await resetWebsiteCms(auth.organizationId, auth.profileId);
    const reval = await pingPublicSiteRevalidate();
    revalidatePath("/website");
    return { ok: true, envelope, siteRevalidated: reval.triggered };
  } catch (error) {
    return {
      ok: false,
      error: formatError(error, "Não foi possível repor os valores originais."),
    };
  }
}

export async function uploadWebsiteCmsAssetAction(input: {
  filename: string;
  mimeType: string;
  base64Data: string;
  width?: number | null;
  height?: number | null;
  altText?: string;
}): Promise<
  { ok: true; asset: WebsiteCmsAssetSummary } | { ok: false; error: string }
> {
  try {
    const auth = await requireRole(MANAGEMENT_ROLES);
    const asset = await createWebsiteCmsAsset(
      auth.organizationId,
      auth.profileId,
      input
    );
    revalidatePath("/website");
    return { ok: true, asset };
  } catch (error) {
    return {
      ok: false,
      error: formatError(error, "Não foi possível carregar a imagem."),
    };
  }
}

export async function deleteWebsiteCmsAssetAction(
  assetId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const auth = await requireRole(MANAGEMENT_ROLES);
    const deleted = await deleteWebsiteCmsAsset(auth.organizationId, assetId);
    if (!deleted) {
      return { ok: false, error: "Imagem não encontrada." };
    }
    revalidatePath("/website");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: formatError(error, "Não foi possível eliminar a imagem."),
    };
  }
}

export async function generateWebsiteProjectCopyAction(input: {
  vehicle: string;
  finishOrColor?: string;
  categories: WebsiteProjectCategory[];
  notes?: string;
  existingSlugs?: string[];
}): Promise<
  { ok: true; copy: GeneratedWebsiteProjectCopy } | { ok: false; error: string }
> {
  try {
    const auth = await requireRole(MANAGEMENT_ROLES);
    const rate = consumeAiRateLimit(`website-cms-copy:${auth.profileId}`, 20, 60_000);
    if (!rate.ok) {
      return { ok: false, error: "Demasiados pedidos à IA. Aguarda uns segundos e tenta novamente." };
    }

    const vehicle = typeof input.vehicle === "string" ? input.vehicle.trim() : "";
    if (vehicle.length < 2) {
      return { ok: false, error: "Indica primeiro o modelo da viatura ou nome do trabalho." };
    }

    const validCategories = Array.isArray(input.categories)
      ? input.categories.filter((c) => WEBSITE_PROJECT_CATEGORIES.includes(c))
      : [];

    const copy = await generateWebsiteProjectCopy({
      vehicle,
      finishOrColor: input.finishOrColor,
      categories: validCategories.length > 0 ? validCategories : ["PPF"],
      notes: input.notes,
      existingSlugs: Array.isArray(input.existingSlugs) ? input.existingSlugs : [],
    });

    return { ok: true, copy };
  } catch (error) {
    return {
      ok: false,
      error: formatError(error, "Não foi possível gerar a copy do projeto."),
    };
  }
}
