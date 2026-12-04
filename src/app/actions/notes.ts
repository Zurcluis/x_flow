"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/server/auth";
import { SCHEDULING_ROLES } from "@/lib/roles";
import type { NoteFolder, NoteItem } from "@/domains/notes/types";
import {
  createNote,
  createNoteFolder,
  deleteNoteFolder,
  deleteNotePermanently,
  emptyNotesTrash,
  moveNoteToTrash,
  renameNoteFolder,
  restoreNoteFromTrash,
  updateNote,
  type CreateNoteInput,
  type UpdateNotePatch,
} from "@/server/notes";

export async function createNoteAction(
  input: CreateNoteInput = {}
): Promise<{ ok: true; note: NoteItem } | { ok: false; error: string }> {
  try {
    const auth = await requireRole(SCHEDULING_ROLES);
    const note = await createNote(auth.organizationId, auth.profileId, input);
    revalidatePath("/notes");
    return { ok: true, note };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro ao criar nota." };
  }
}

export async function updateNoteAction(
  noteId: string,
  patch: UpdateNotePatch
): Promise<{ ok: true; note: NoteItem } | { ok: false; error: string }> {
  try {
    const auth = await requireRole(SCHEDULING_ROLES);
    const note = await updateNote(auth.organizationId, auth.profileId, noteId, patch);
    return { ok: true, note };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro ao guardar nota." };
  }
}

export async function moveNoteToTrashAction(
  noteId: string
): Promise<{ ok: true; note: NoteItem } | { ok: false; error: string }> {
  try {
    const auth = await requireRole(SCHEDULING_ROLES);
    const note = await moveNoteToTrash(auth.organizationId, auth.profileId, noteId);
    revalidatePath("/notes");
    return { ok: true, note };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro ao apagar nota." };
  }
}

export async function restoreNoteFromTrashAction(
  noteId: string
): Promise<{ ok: true; note: NoteItem } | { ok: false; error: string }> {
  try {
    const auth = await requireRole(SCHEDULING_ROLES);
    const note = await restoreNoteFromTrash(auth.organizationId, auth.profileId, noteId);
    revalidatePath("/notes");
    return { ok: true, note };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro ao restaurar nota." };
  }
}

export async function deleteNotePermanentlyAction(
  noteId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const auth = await requireRole(SCHEDULING_ROLES);
    await deleteNotePermanently(auth.organizationId, auth.profileId, noteId);
    revalidatePath("/notes");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro ao eliminar nota." };
  }
}

export async function emptyNotesTrashAction(): Promise<
  { ok: true; deleted: number } | { ok: false; error: string }
> {
  try {
    const auth = await requireRole(SCHEDULING_ROLES);
    const deleted = await emptyNotesTrash(auth.organizationId, auth.profileId);
    revalidatePath("/notes");
    return { ok: true, deleted };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro ao esvaziar lixo." };
  }
}

export async function createNoteFolderAction(
  name: string
): Promise<{ ok: true; folder: NoteFolder } | { ok: false; error: string }> {
  try {
    const auth = await requireRole(SCHEDULING_ROLES);
    const folder = await createNoteFolder(auth.organizationId, auth.profileId, name);
    revalidatePath("/notes");
    return { ok: true, folder };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro ao criar pasta." };
  }
}

export async function renameNoteFolderAction(
  folderId: string,
  name: string
): Promise<{ ok: true; folder: NoteFolder } | { ok: false; error: string }> {
  try {
    const auth = await requireRole(SCHEDULING_ROLES);
    const folder = await renameNoteFolder(auth.organizationId, auth.profileId, folderId, name);
    revalidatePath("/notes");
    return { ok: true, folder };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro ao renomear pasta." };
  }
}

export async function deleteNoteFolderAction(
  folderId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const auth = await requireRole(SCHEDULING_ROLES);
    await deleteNoteFolder(auth.organizationId, auth.profileId, folderId);
    revalidatePath("/notes");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro ao apagar pasta." };
  }
}
