import type { SocialPostDriveBackupResult, SocialPostRecord } from "@/domains/marketing/types";
import { callComposioMcp } from "./composio-instagram";
import { buildBackupFolderName, extensionForMime, slugifyTitle } from "./drive-naming";

interface DriveToolResult {
  successful: boolean;
  data: Record<string, unknown>;
  error?: string;
}

function unwrapToolResponse(payload: Record<string, unknown>): DriveToolResult {
  const root = (payload.data ?? {}) as Record<string, unknown>;
  const results = Array.isArray(root.results)
    ? (root.results as Array<Record<string, unknown>>)
    : [];
  const first = results[0];
  if (!first) {
    return {
      successful: false,
      data: {},
      error: typeof payload.error === "string" ? payload.error : "Sem resposta do Google Drive.",
    };
  }
  const response = (first.response ?? {}) as Record<string, unknown>;
  const error =
    (typeof response.error === "string" && response.error) ||
    (typeof first.error === "string" && first.error) ||
    undefined;
  return {
    successful: response.successful === true && first.error == null,
    data: (response.data ?? response.data_preview ?? {}) as Record<string, unknown>,
    error,
  };
}

async function runDriveTool(
  apiKey: string,
  toolSlug: string,
  args: Record<string, unknown>
): Promise<DriveToolResult> {
  const payload = await callComposioMcp(apiKey, "COMPOSIO_MULTI_EXECUTE_TOOL", {
    sync_response_to_workbench: false,
    tools: [{ tool_slug: toolSlug, arguments: args }],
  });
  return unwrapToolResponse(payload);
}

function escapeDriveQuery(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

async function findFolderId(
  apiKey: string,
  name: string,
  parentId?: string
): Promise<string | null> {
  const args: Record<string, unknown> = { name_exact: name };
  if (parentId) args.parent_folder_id = parentId;
  const res = await runDriveTool(apiKey, "GOOGLEDRIVE_FIND_FOLDER", args);
  const files = Array.isArray(res.data.files)
    ? (res.data.files as Array<Record<string, unknown>>)
    : [];
  const match = files.find(
    (file) =>
      String(file.name) === name &&
      String(file.mimeType) === "application/vnd.google-apps.folder"
  );
  return match ? String(match.id) : null;
}

async function ensureFolderId(apiKey: string, name: string, parentId?: string): Promise<string> {
  const existing = await findFolderId(apiKey, name, parentId);
  if (existing) return existing;

  const args: Record<string, unknown> = { name };
  if (parentId) args.parent_id = parentId;
  const res = await runDriveTool(apiKey, "GOOGLEDRIVE_CREATE_FOLDER", args);
  const fileBlock = res.data.file as Record<string, unknown> | undefined;
  const id = String(res.data.id ?? fileBlock?.id ?? "");
  if (!id) {
    throw new Error(
      `Não foi possível criar a pasta "${name}" no Drive${res.error ? `: ${res.error}` : "."}`
    );
  }
  return id;
}

async function fileExists(apiKey: string, name: string, folderId: string): Promise<boolean> {
  const query = `name = '${escapeDriveQuery(name)}' and '${escapeDriveQuery(
    folderId
  )}' in parents and trashed = false`;
  const res = await runDriveTool(apiKey, "GOOGLEDRIVE_FIND_FILE", { q: query, pageSize: 10 });
  const files = Array.isArray(res.data.files)
    ? (res.data.files as Array<Record<string, unknown>>)
    : [];
  return files.some((file) => String(file.name) === name);
}

async function uploadFromUrl(
  apiKey: string,
  input: { sourceUrl: string; name: string; mime: string; folderId: string }
): Promise<void> {
  const res = await runDriveTool(apiKey, "GOOGLEDRIVE_UPLOAD_FROM_URL", {
    source_url: input.sourceUrl,
    name: input.name,
    mime_type: input.mime,
    parent_folder_id: input.folderId,
    supports_all_drives: true,
  });
  if (!res.successful) {
    throw new Error(
      `Falha ao enviar "${input.name}" para o Drive${res.error ? `: ${res.error}` : "."}`
    );
  }
}

export interface DriveMediaUpload {
  url: string;
  mimeType: string;
}

export async function backupSocialPostToDrive(params: {
  apiKey: string;
  post: SocialPostRecord;
  media: DriveMediaUpload[];
  manifestUrl: string;
}): Promise<SocialPostDriveBackupResult> {
  const { apiKey, post, media, manifestUrl } = params;

  const dateSource = post.scheduledFor ?? post.createdAt.slice(0, 10);
  const month = dateSource.slice(0, 7) || post.createdAt.slice(0, 7);
  const day = dateSource.slice(8, 10) || "00";
  const monthNum = dateSource.slice(5, 7) || "00";
  const dateLabel = `${day}-${monthNum}`;
  const slug = slugifyTitle(post.title) || "publicacao";
  const folderName = buildBackupFolderName(post);

  const rootId = await ensureFolderId(apiKey, "X-Motion");
  const publicacoesId = await ensureFolderId(apiKey, "Publicações", rootId);
  const monthId = await ensureFolderId(apiKey, month, publicacoesId);
  const folderId = await ensureFolderId(apiKey, folderName, monthId);

  let uploaded = 0;
  let skipped = 0;

  for (let index = 0; index < media.length; index += 1) {
    const item = media[index];
    const fileName = `${String(index + 1).padStart(2, "0")}-${slug}.${extensionForMime(
      item.mimeType
    )}`;
    if (await fileExists(apiKey, fileName, folderId)) {
      skipped += 1;
      continue;
    }
    await uploadFromUrl(apiKey, {
      sourceUrl: item.url,
      name: fileName,
      mime: item.mimeType || "image/jpeg",
      folderId,
    });
    uploaded += 1;
  }

  const manifestName = `${dateLabel}-publicacao.json`;
  let manifestUploaded = false;
  if (!(await fileExists(apiKey, manifestName, folderId))) {
    await uploadFromUrl(apiKey, {
      sourceUrl: manifestUrl,
      name: manifestName,
      mime: "application/json",
      folderId,
    });
    manifestUploaded = true;
  }

  return {
    folderId,
    folderName,
    folderUrl: `https://drive.google.com/drive/folders/${folderId}`,
    uploaded,
    skipped,
    manifestUploaded,
  };
}
