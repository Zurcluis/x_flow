import { getDb } from "@/lib/db";
import type { NoteFolder, NoteItem } from "@/domains/notes/types";

type Row = Record<string, unknown>;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertUuid(value: string, label: string): void {
  if (!UUID_RE.test(value)) {
    throw new Error(`${label} inválido.`);
  }
}

function iso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function mapFolder(row: Row): NoteFolder {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    profileId: row.profile_id ? String(row.profile_id) : null,
    name: String(row.name),
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function mapNote(row: Row): NoteItem {
  const plateDisplay = row.vehicle_plate ? String(row.vehicle_plate) : "";
  const makeModel = [row.vehicle_make, row.vehicle_model].filter(Boolean).join(" ").trim();
  const vehicleLabel =
    makeModel && plateDisplay
      ? `${makeModel} (${plateDisplay})`
      : makeModel || plateDisplay || null;

  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    profileId: String(row.profile_id),
    authorName: row.author_name ? String(row.author_name) : undefined,
    folderId: row.folder_id ? String(row.folder_id) : null,
    folderName: row.folder_name ? String(row.folder_name) : null,
    title: String(row.title ?? ""),
    body: String(row.body ?? ""),
    pinned: Boolean(row.pinned),
    pinnedAt: row.pinned_at ? iso(row.pinned_at) : null,
    isShared: Boolean(row.is_shared),
    vehicleId: row.vehicle_id ? String(row.vehicle_id) : null,
    vehicleLabel,
    customerId: row.customer_id ? String(row.customer_id) : null,
    customerName: row.customer_name ? String(row.customer_name) : null,
    deletedAt: row.deleted_at ? iso(row.deleted_at) : null,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

const NOTE_SELECT = `
  SELECT
    n.*,
    f.name AS folder_name,
    p.name AS author_name,
    v.make AS vehicle_make,
    v.model AS vehicle_model,
    v.plate_display AS vehicle_plate,
    c.name AS customer_name
  FROM notes n
  LEFT JOIN note_folders f ON f.id = n.folder_id AND f.organization_id = n.organization_id
  LEFT JOIN profiles p ON p.id = n.profile_id
  LEFT JOIN vehicles v ON v.id = n.vehicle_id AND v.organization_id = n.organization_id
  LEFT JOIN customers c ON c.id = n.customer_id AND c.organization_id = n.organization_id
`;

export async function listNoteFolders(
  organizationId: string,
  profileId: string
): Promise<NoteFolder[]> {
  assertUuid(organizationId, "Organização");
  assertUuid(profileId, "Perfil");
  const { rows } = await getDb().query<Row>(
    `SELECT * FROM note_folders
     WHERE organization_id = $1 AND (profile_id = $2 OR profile_id IS NULL)
     ORDER BY sort_order ASC, created_at ASC`,
    [organizationId, profileId]
  );
  return rows.map(mapFolder);
}

export async function createNoteFolder(
  organizationId: string,
  profileId: string,
  rawName: string
): Promise<NoteFolder> {
  assertUuid(organizationId, "Organização");
  assertUuid(profileId, "Perfil");
  const name = rawName.trim();
  if (name.length < 1 || name.length > 80) {
    throw new Error("O nome da pasta deve ter entre 1 e 80 caracteres.");
  }

  const { rows } = await getDb().query<Row>(
    `INSERT INTO note_folders (organization_id, profile_id, name, sort_order)
     VALUES (
       $1,
       $2,
       $3,
       COALESCE((SELECT MAX(sort_order) + 1 FROM note_folders WHERE organization_id = $1 AND profile_id = $2), 0)
     )
     RETURNING *`,
    [organizationId, profileId, name]
  );
  return mapFolder(rows[0]);
}

export async function renameNoteFolder(
  organizationId: string,
  profileId: string,
  folderId: string,
  rawName: string
): Promise<NoteFolder> {
  assertUuid(organizationId, "Organização");
  assertUuid(profileId, "Perfil");
  assertUuid(folderId, "Pasta");
  const name = rawName.trim();
  if (name.length < 1 || name.length > 80) {
    throw new Error("O nome da pasta deve ter entre 1 e 80 caracteres.");
  }

  const { rows } = await getDb().query<Row>(
    `UPDATE note_folders
     SET name = $4, updated_at = NOW()
     WHERE id = $1 AND organization_id = $2 AND (profile_id = $3 OR profile_id IS NULL)
     RETURNING *`,
    [folderId, organizationId, profileId, name]
  );
  if (!rows[0]) throw new Error("Pasta não encontrada.");
  return mapFolder(rows[0]);
}

export async function deleteNoteFolder(
  organizationId: string,
  profileId: string,
  folderId: string
): Promise<void> {
  assertUuid(organizationId, "Organização");
  assertUuid(profileId, "Perfil");
  assertUuid(folderId, "Pasta");

  const { rowCount } = await getDb().query(
    `DELETE FROM note_folders
     WHERE id = $1 AND organization_id = $2 AND profile_id = $3`,
    [folderId, organizationId, profileId]
  );
  if (!rowCount) throw new Error("Pasta não encontrada.");
}

export async function listNotes(
  organizationId: string,
  profileId: string
): Promise<NoteItem[]> {
  assertUuid(organizationId, "Organização");
  assertUuid(profileId, "Perfil");
  const db = getDb();

  // Limpeza automática estilo Notas do iPhone (> 30 dias no lixo)
  await db.query(
    `DELETE FROM notes
     WHERE organization_id = $1
       AND profile_id = $2
       AND deleted_at IS NOT NULL
       AND deleted_at < NOW() - INTERVAL '30 days'`,
    [organizationId, profileId]
  );

  const { rows } = await db.query<Row>(
    `${NOTE_SELECT}
     WHERE n.organization_id = $1 AND (n.profile_id = $2 OR n.is_shared = TRUE)
     ORDER BY n.pinned DESC, n.updated_at DESC`,
    [organizationId, profileId]
  );
  return rows.map(mapNote);
}

export interface CreateNoteInput {
  folderId?: string | null;
  title?: string;
  body?: string;
  pinned?: boolean;
  isShared?: boolean;
  vehicleId?: string | null;
  customerId?: string | null;
}

export interface UpdateNotePatch {
  folderId?: string | null;
  title?: string;
  body?: string;
  pinned?: boolean;
  isShared?: boolean;
  vehicleId?: string | null;
  customerId?: string | null;
}

function sanitizeTitle(raw: string | undefined): string {
  return (raw ?? "").slice(0, 500);
}

function sanitizeBody(raw: string | undefined): string {
  return (raw ?? "").slice(0, 100_000);
}

async function selectNoteById(
  organizationId: string,
  noteId: string
): Promise<NoteItem> {
  const { rows } = await getDb().query<Row>(
    `${NOTE_SELECT}
     WHERE n.id = $1 AND n.organization_id = $2`,
    [noteId, organizationId]
  );
  if (!rows[0]) throw new Error("Nota não encontrada.");
  return mapNote(rows[0]);
}

export async function createNote(
  organizationId: string,
  profileId: string,
  input: CreateNoteInput = {}
): Promise<NoteItem> {
  assertUuid(organizationId, "Organização");
  assertUuid(profileId, "Perfil");
  if (input.folderId) assertUuid(input.folderId, "Pasta");
  if (input.vehicleId) assertUuid(input.vehicleId, "Viatura");
  if (input.customerId) assertUuid(input.customerId, "Cliente");

  const pinned = Boolean(input.pinned);
  const { rows } = await getDb().query<Row>(
    `INSERT INTO notes
      (organization_id, profile_id, folder_id, title, body, pinned, pinned_at, is_shared, vehicle_id, customer_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id`,
    [
      organizationId,
      profileId,
      input.folderId ?? null,
      sanitizeTitle(input.title),
      sanitizeBody(input.body),
      pinned,
      pinned ? new Date() : null,
      Boolean(input.isShared),
      input.vehicleId ?? null,
      input.customerId ?? null,
    ]
  );
  return selectNoteById(organizationId, String(rows[0].id));
}

export async function updateNote(
  organizationId: string,
  profileId: string,
  noteId: string,
  patch: UpdateNotePatch
): Promise<NoteItem> {
  assertUuid(organizationId, "Organização");
  assertUuid(profileId, "Perfil");
  assertUuid(noteId, "Nota");
  if (patch.folderId) assertUuid(patch.folderId, "Pasta");
  if (patch.vehicleId) assertUuid(patch.vehicleId, "Viatura");
  if (patch.customerId) assertUuid(patch.customerId, "Cliente");

  const setClauses: string[] = ["updated_at = NOW()"];
  const params: unknown[] = [noteId, organizationId, profileId];

  if ("folderId" in patch) {
    params.push(patch.folderId ?? null);
    setClauses.push(`folder_id = $${params.length}`);
  }
  if ("title" in patch) {
    params.push(sanitizeTitle(patch.title));
    setClauses.push(`title = $${params.length}`);
  }
  if ("body" in patch) {
    params.push(sanitizeBody(patch.body));
    setClauses.push(`body = $${params.length}`);
  }
  if ("pinned" in patch) {
    const pinned = Boolean(patch.pinned);
    params.push(pinned);
    setClauses.push(`pinned = $${params.length}`);
    params.push(pinned ? new Date() : null);
    setClauses.push(`pinned_at = $${params.length}`);
  }
  if ("isShared" in patch) {
    params.push(Boolean(patch.isShared));
    setClauses.push(`is_shared = $${params.length}`);
  }
  if ("vehicleId" in patch) {
    params.push(patch.vehicleId ?? null);
    setClauses.push(`vehicle_id = $${params.length}`);
  }
  if ("customerId" in patch) {
    params.push(patch.customerId ?? null);
    setClauses.push(`customer_id = $${params.length}`);
  }

  const { rows } = await getDb().query<Row>(
    `UPDATE notes
     SET ${setClauses.join(", ")}
     WHERE id = $1 AND organization_id = $2 AND (profile_id = $3 OR is_shared = TRUE)
     RETURNING id`,
    params
  );
  if (!rows[0]) throw new Error("Nota não encontrada ou sem permissão.");
  return selectNoteById(organizationId, String(rows[0].id));
}

export async function moveNoteToTrash(
  organizationId: string,
  profileId: string,
  noteId: string
): Promise<NoteItem> {
  assertUuid(organizationId, "Organização");
  assertUuid(profileId, "Perfil");
  assertUuid(noteId, "Nota");

  const { rows } = await getDb().query<Row>(
    `UPDATE notes
     SET deleted_at = NOW(), pinned = FALSE, pinned_at = NULL, updated_at = NOW()
     WHERE id = $1 AND organization_id = $2 AND (profile_id = $3 OR is_shared = TRUE)
     RETURNING id`,
    [noteId, organizationId, profileId]
  );
  if (!rows[0]) throw new Error("Nota não encontrada.");
  return selectNoteById(organizationId, String(rows[0].id));
}

export async function restoreNoteFromTrash(
  organizationId: string,
  profileId: string,
  noteId: string
): Promise<NoteItem> {
  assertUuid(organizationId, "Organização");
  assertUuid(profileId, "Perfil");
  assertUuid(noteId, "Nota");

  const { rows } = await getDb().query<Row>(
    `UPDATE notes
     SET deleted_at = NULL, updated_at = NOW()
     WHERE id = $1 AND organization_id = $2 AND (profile_id = $3 OR is_shared = TRUE)
     RETURNING id`,
    [noteId, organizationId, profileId]
  );
  if (!rows[0]) throw new Error("Nota não encontrada.");
  return selectNoteById(organizationId, String(rows[0].id));
}

export async function deleteNotePermanently(
  organizationId: string,
  profileId: string,
  noteId: string
): Promise<void> {
  assertUuid(organizationId, "Organização");
  assertUuid(profileId, "Perfil");
  assertUuid(noteId, "Nota");

  const { rowCount } = await getDb().query(
    `DELETE FROM notes
     WHERE id = $1 AND organization_id = $2 AND (profile_id = $3 OR is_shared = TRUE)`,
    [noteId, organizationId, profileId]
  );
  if (!rowCount) throw new Error("Nota não encontrada.");
}

export async function emptyNotesTrash(
  organizationId: string,
  profileId: string
): Promise<number> {
  assertUuid(organizationId, "Organização");
  assertUuid(profileId, "Perfil");

  const { rowCount } = await getDb().query(
    `DELETE FROM notes
     WHERE organization_id = $1 AND profile_id = $2 AND deleted_at IS NOT NULL`,
    [organizationId, profileId]
  );
  return rowCount ?? 0;
}
