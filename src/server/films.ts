import { getDb } from "@/lib/db";
import { FinishPreset } from "@/domains/intelligence/types";

type Row = Record<string, unknown>;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const FILM_TYPES = new Set<FinishPreset["type"]>([
  "clear_ppf_gloss",
  "clear_ppf_matte",
  "color_ppf",
  "vinyl_wrap",
  "chrome_delete",
]);

const FILM_FINISHES = new Set<FinishPreset["textureEffect"]>([
  "gloss",
  "satin",
  "matte",
  "carbon",
]);

export interface FilmInput {
  name: string;
  brand: string;
  sku?: string | null;
  type: FinishPreset["type"];
  textureEffect: FinishPreset["textureEffect"];
  colorHex: string;
  glossGu?: number;
  metallic?: number;
  flakeScale?: number;
  costPerMeterCents: number;
  warrantyYears: number;
  active?: boolean;
}

function mapFilm(r: Row): FinishPreset {
  return {
    id: String(r.id),
    name: String(r.name),
    brand: String(r.brand),
    type: r.type as FinishPreset["type"],
    colorHex: String(r.color_hex),
    textureEffect: r.finish as FinishPreset["textureEffect"],
    costPerMeterCents: Number(r.cost_per_meter_cents),
    warrantyYears: Number(r.warranty_years),
    glossGu: r.gloss_gu === null || r.gloss_gu === undefined ? undefined : Number(r.gloss_gu),
    metallic: r.metallic === null || r.metallic === undefined ? undefined : Number(r.metallic),
    flakeScale: r.flake_scale === null || r.flake_scale === undefined ? undefined : Number(r.flake_scale),
    sku: (r.sku as string) ?? undefined,
    active: r.active === undefined ? true : Boolean(r.active),
  };
}

function text(value: unknown, label: string, maxLength: number): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${label} é obrigatório.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) throw new Error(`${label} é demasiado longo.`);
  return trimmed;
}

function optionalText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLength);
}

function numberInRange(value: unknown, label: string, min: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new Error(`${label} tem de estar entre ${min} e ${max}.`);
  }
  return parsed;
}

function integerInRange(value: unknown, label: string, min: number, max: number): number {
  const parsed = Math.round(Number(value));
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new Error(`${label} tem de estar entre ${min} e ${max}.`);
  }
  return parsed;
}

function normalizeFilm(input: FilmInput) {
  const type = String(input.type) as FinishPreset["type"];
  if (!FILM_TYPES.has(type)) throw new Error("Tipo de película inválido.");
  const finish = String(input.textureEffect) as FinishPreset["textureEffect"];
  if (!FILM_FINISHES.has(finish)) throw new Error("Acabamento inválido.");
  const colorHex = text(input.colorHex, "Cor", 9);
  if (!/^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(colorHex)) {
    throw new Error("A cor tem de ser um valor hexadecimal (#RRGGBB).");
  }
  return {
    name: text(input.name, "Nome", 150),
    brand: text(input.brand, "Marca", 100),
    sku: optionalText(input.sku, 100),
    type,
    finish,
    colorHex,
    glossGu: numberInRange(input.glossGu ?? 80, "Brilho", 0, 120),
    metallic: numberInRange(input.metallic ?? 0, "Metálico", 0, 1),
    flakeScale: numberInRange(input.flakeScale ?? 0, "Granulação", 0, 3),
    costPerMeterCents: integerInRange(input.costPerMeterCents, "Custo por metro", 0, 100_000),
    warrantyYears: integerInRange(input.warrantyYears, "Garantia", 0, 50),
    active: input.active !== false,
  };
}

/** Catálogo de películas da organização (tabela films). Devolve [] se ainda não migrada. */
export async function listFilms(
  organizationId: string,
  options: { includeInactive?: boolean } = {}
): Promise<FinishPreset[]> {
  try {
    const { rows } = await getDb().query<Row>(
      `SELECT id, name, brand, sku, type, finish, color_hex, gloss_gu, metallic, flake_scale,
              cost_per_meter_cents, warranty_years, active
       FROM films
       WHERE organization_id = $1
         ${options.includeInactive ? "" : "AND active = TRUE"}
       ORDER BY brand, name`,
      [organizationId]
    );
    return rows.map(mapFilm);
  } catch {
    return [];
  }
}

export async function createFilm(
  organizationId: string,
  input: FilmInput
): Promise<FinishPreset> {
  const data = normalizeFilm(input);
  const { rows } = await getDb().query<Row>(
    `INSERT INTO films
       (organization_id, name, brand, sku, type, finish, color_hex,
        gloss_gu, metallic, flake_scale, cost_per_meter_cents, warranty_years, active)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     RETURNING *`,
    [
      organizationId,
      data.name,
      data.brand,
      data.sku,
      data.type,
      data.finish,
      data.colorHex,
      data.glossGu,
      data.metallic,
      data.flakeScale,
      data.costPerMeterCents,
      data.warrantyYears,
      data.active,
    ]
  );
  return mapFilm(rows[0]);
}

export async function updateFilm(
  organizationId: string,
  filmId: string,
  input: FilmInput
): Promise<FinishPreset> {
  if (!UUID_RE.test(filmId)) throw new Error("Película não encontrada.");
  const data = normalizeFilm(input);
  const { rows } = await getDb().query<Row>(
    `UPDATE films SET
       name=$3, brand=$4, sku=$5, type=$6, finish=$7, color_hex=$8,
       gloss_gu=$9, metallic=$10, flake_scale=$11,
       cost_per_meter_cents=$12, warranty_years=$13, active=$14
     WHERE id=$1 AND organization_id=$2
     RETURNING *`,
    [
      filmId,
      organizationId,
      data.name,
      data.brand,
      data.sku,
      data.type,
      data.finish,
      data.colorHex,
      data.glossGu,
      data.metallic,
      data.flakeScale,
      data.costPerMeterCents,
      data.warrantyYears,
      data.active,
    ]
  );
  if (rows.length === 0) throw new Error("Película não encontrada.");
  return mapFilm(rows[0]);
}

export async function setFilmActive(
  organizationId: string,
  filmId: string,
  active: boolean
): Promise<void> {
  if (!UUID_RE.test(filmId)) throw new Error("Película não encontrada.");
  const { rowCount } = await getDb().query(
    `UPDATE films SET active = $3 WHERE id = $1 AND organization_id = $2`,
    [filmId, organizationId, Boolean(active)]
  );
  if (!rowCount) throw new Error("Película não encontrada.");
}

export async function deleteFilm(organizationId: string, filmId: string): Promise<void> {
  if (!UUID_RE.test(filmId)) throw new Error("Película não encontrada.");
  const { rowCount } = await getDb().query(
    `DELETE FROM films WHERE id = $1 AND organization_id = $2`,
    [filmId, organizationId]
  );
  if (!rowCount) throw new Error("Película não encontrada.");
}
