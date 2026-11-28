import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { DEFAULT_WEBSITE_CMS_DOCUMENT } from "@/domains/website-cms/defaults";
import {
  ALLOWED_ASSET_MIME_TYPES,
  MAX_WEBSITE_ASSET_BYTES,
  validateAndNormalizeCmsDocument,
  WebsiteCmsValidationError,
} from "@/domains/website-cms/validation";
import type {
  WebsiteCmsAssetSummary,
  WebsiteCmsDocument,
  WebsiteCmsEnvelope,
} from "@/domains/website-cms/types";
import { getDb, waitForBootstrap } from "@/lib/db";
import { getPrimaryOrganizationId } from "@/server/org";

async function withOrgTransaction<T>(
  organizationId: string,
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getDb().connect();
  try {
    await waitForBootstrap(client);
    await client.query("BEGIN");
    await client.query(
      "SELECT set_config('app.current_organization_id', $1, true)",
      [organizationId]
    );
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function getWebsiteCms(
  organizationId?: string
): Promise<WebsiteCmsEnvelope> {
  const orgId = organizationId || (await getPrimaryOrganizationId());
  return withOrgTransaction(orgId, async (client) => {
    const res = await client.query<{
      content_json: unknown;
      version: number;
      updated_at: string;
    }>(
      `SELECT content_json, version, updated_at
       FROM website_cms_configs
       WHERE organization_id = $1
       LIMIT 1`,
      [orgId]
    );

    if (res.rowCount === 0) {
      return {
        document: DEFAULT_WEBSITE_CMS_DOCUMENT,
        version: 1,
        updatedAt: null,
      };
    }

    const row = res.rows[0];
    const normalized = validateAndNormalizeCmsDocument(
      row.content_json,
      DEFAULT_WEBSITE_CMS_DOCUMENT
    );
    return {
      document: normalized,
      version: row.version,
      updatedAt: row.updated_at,
    };
  });
}

export async function saveWebsiteCms(
  organizationId: string,
  profileId: string,
  rawDocument: unknown
): Promise<WebsiteCmsEnvelope> {
  const normalized = validateAndNormalizeCmsDocument(
    rawDocument,
    DEFAULT_WEBSITE_CMS_DOCUMENT
  );

  return withOrgTransaction(organizationId, async (client) => {
    const res = await client.query<{
      version: number;
      updated_at: string;
    }>(
      `INSERT INTO website_cms_configs (organization_id, content_json, version, updated_by, updated_at)
       VALUES ($1, $2::jsonb, 1, $3, NOW())
       ON CONFLICT (organization_id) DO UPDATE SET
         content_json = EXCLUDED.content_json,
         version = website_cms_configs.version + 1,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()
       RETURNING version, updated_at`,
      [organizationId, JSON.stringify(normalized), profileId]
    );

    return {
      document: normalized,
      version: res.rows[0].version,
      updatedAt: res.rows[0].updated_at,
    };
  });
}

export async function resetWebsiteCms(
  organizationId: string,
  profileId: string
): Promise<WebsiteCmsEnvelope> {
  return saveWebsiteCms(organizationId, profileId, DEFAULT_WEBSITE_CMS_DOCUMENT);
}

export async function listWebsiteCmsAssets(
  organizationId: string
): Promise<WebsiteCmsAssetSummary[]> {
  return withOrgTransaction(organizationId, async (client) => {
    const res = await client.query<{
      id: string;
      filename: string;
      mime_type: "image/jpeg" | "image/png" | "image/webp";
      byte_size: number;
      width: number | null;
      height: number | null;
      alt_text: string;
      created_at: string;
    }>(
      `SELECT id, filename, mime_type, byte_size, width, height, alt_text, created_at
       FROM website_cms_assets
       WHERE organization_id = $1
       ORDER BY created_at DESC
       LIMIT 150`,
      [organizationId]
    );

    return res.rows.map((row) => ({
      id: row.id,
      filename: row.filename,
      mimeType: row.mime_type,
      byteSize: row.byte_size,
      width: row.width,
      height: row.height,
      altText: row.alt_text,
      url: `/api/site/assets/${row.id}`,
      createdAt: row.created_at,
    }));
  });
}

export async function createWebsiteCmsAsset(
  organizationId: string,
  profileId: string,
  input: {
    filename: string;
    mimeType: string;
    base64Data: string;
    width?: number | null;
    height?: number | null;
    altText?: string;
  }
): Promise<WebsiteCmsAssetSummary> {
  if (
    !(ALLOWED_ASSET_MIME_TYPES as readonly string[]).includes(input.mimeType)
  ) {
    throw new WebsiteCmsValidationError(
      "Formato de imagem inválido. Use JPG, PNG ou WebP."
    );
  }

  const cleanBase64 = input.base64Data.replace(/^data:[^;]+;base64,/, "").trim();
  if (!/^[A-Za-z0-9+/=]+$/.test(cleanBase64)) {
    throw new WebsiteCmsValidationError("Dados da imagem inválidos.");
  }

  const byteSize = Buffer.byteLength(cleanBase64, "base64");
  if (byteSize <= 0 || byteSize > MAX_WEBSITE_ASSET_BYTES) {
    throw new WebsiteCmsValidationError(
      "A imagem excede o limite de 4.5 MB."
    );
  }

  const safeFilename =
    input.filename
      .replace(/[^A-Za-z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 120) || "imagem.webp";
  const altText = (input.altText ?? "").trim().slice(0, 240);
  const id = randomUUID();

  return withOrgTransaction(organizationId, async (client) => {
    const res = await client.query<{
      id: string;
      filename: string;
      mime_type: "image/jpeg" | "image/png" | "image/webp";
      byte_size: number;
      width: number | null;
      height: number | null;
      alt_text: string;
      created_at: string;
    }>(
      `INSERT INTO website_cms_assets (
         id, organization_id, filename, mime_type, byte_size, width, height, alt_text, data_base64, created_by
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id, filename, mime_type, byte_size, width, height, alt_text, created_at`,
      [
        id,
        organizationId,
        safeFilename,
        input.mimeType,
        byteSize,
        input.width && input.width > 0 ? Math.round(input.width) : null,
        input.height && input.height > 0 ? Math.round(input.height) : null,
        altText,
        cleanBase64,
        profileId,
      ]
    );

    const row = res.rows[0];
    return {
      id: row.id,
      filename: row.filename,
      mimeType: row.mime_type,
      byteSize: row.byte_size,
      width: row.width,
      height: row.height,
      altText: row.alt_text,
      url: `/api/site/assets/${row.id}`,
      createdAt: row.created_at,
    };
  });
}

export async function getWebsiteCmsAssetBinary(assetId: string): Promise<{
  mimeType: string;
  buffer: Buffer;
} | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(assetId)) {
    return null;
  }

  const orgId = await getPrimaryOrganizationId();
  return withOrgTransaction(orgId, async (client) => {
    const res = await client.query<{
      mime_type: string;
      data_base64: string;
    }>(
      `SELECT mime_type, data_base64
       FROM website_cms_assets
       WHERE id = $1 AND organization_id = $2
       LIMIT 1`,
      [assetId, orgId]
    );

    if (res.rowCount === 0) return null;
    return {
      mimeType: res.rows[0].mime_type,
      buffer: Buffer.from(res.rows[0].data_base64, "base64"),
    };
  });
}

export async function deleteWebsiteCmsAsset(
  organizationId: string,
  assetId: string
): Promise<boolean> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(assetId)) {
    return false;
  }

  return withOrgTransaction(organizationId, async (client) => {
    const res = await client.query(
      `DELETE FROM website_cms_assets WHERE id = $1 AND organization_id = $2`,
      [assetId, organizationId]
    );
    return (res.rowCount ?? 0) > 0;
  });
}

/** Rewrites relative `/api/site/assets/...` URLs to an absolute X-Flow origin for the separate site deployment. */
export function resolveAssetUrlsForOrigin(
  document: WebsiteCmsDocument,
  origin: string
): WebsiteCmsDocument {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const absolutize = (src: string) =>
    src.startsWith("/api/site/assets/") ? `${cleanOrigin}${src}` : src;

  return {
    ...document,
    hero: {
      ...document.hero,
      slides: document.hero.slides.map((s) => ({ ...s, src: absolutize(s.src) })),
    },
    services: {
      ...document.services,
      items: document.services.items.map((svc) => ({
        ...svc,
        image: { ...svc.image, src: absolutize(svc.image.src) },
      })),
    },
    projects: document.projects.map((p) => ({
      ...p,
      image: absolutize(p.image),
      gallery: p.gallery.map((g) => ({ ...g, src: absolutize(g.src) })),
    })),
    atelier: {
      ...document.atelier,
      mainImage: { ...document.atelier.mainImage, src: absolutize(document.atelier.mainImage.src) },
      spacePhotos: document.atelier.spacePhotos.map((sp) => ({ ...sp, src: absolutize(sp.src) })),
    },
  };
}
