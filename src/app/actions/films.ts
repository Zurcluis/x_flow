"use server";

import { revalidatePath } from "next/cache";
import { assertManagementAccess, requireAuth } from "@/server/auth";
import {
  createFilm,
  deleteFilm,
  FilmInput,
  setFilmActive,
  updateFilm,
} from "@/server/films";

export type FilmActionResult = { ok: true } | { ok: false; error: string };

function filmError(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function revalidateFilms(): void {
  revalidatePath("/simulator");
  revalidatePath("/settings/pricing");
}

export async function createFilmAction(input: FilmInput): Promise<FilmActionResult> {
  const auth = await requireAuth();
  try {
    assertManagementAccess(auth);
    await createFilm(auth.organizationId, input);
    revalidateFilms();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: filmError(error, "Não foi possível criar a película.") };
  }
}

export async function updateFilmAction(
  filmId: string,
  input: FilmInput
): Promise<FilmActionResult> {
  const auth = await requireAuth();
  try {
    assertManagementAccess(auth);
    await updateFilm(auth.organizationId, filmId, input);
    revalidateFilms();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: filmError(error, "Não foi possível atualizar a película.") };
  }
}

export async function setFilmActiveAction(
  filmId: string,
  active: boolean
): Promise<FilmActionResult> {
  const auth = await requireAuth();
  try {
    assertManagementAccess(auth);
    await setFilmActive(auth.organizationId, filmId, active);
    revalidateFilms();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: filmError(error, "Não foi possível atualizar a película.") };
  }
}

export async function deleteFilmAction(filmId: string): Promise<FilmActionResult> {
  const auth = await requireAuth();
  try {
    assertManagementAccess(auth);
    await deleteFilm(auth.organizationId, filmId);
    revalidateFilms();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: filmError(error, "Não foi possível eliminar a película.") };
  }
}
