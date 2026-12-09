import fs from "node:fs";
import path from "node:path";
import { getDb } from "@/lib/db";
import { workshopDateKey } from "@/domains/calendar/datetime";
import { formatCurrency } from "@/lib/formatting";
import {
  formatPlateForDisplay,
  isValidPlate,
  normalizePlate,
} from "@/domains/vehicles/plate-normalizer";
import {
  parseGenerationYear,
  parseMileage,
  parseOptionalVin,
  VehicleValidationError,
} from "@/domains/vehicles/validation";
import {
  BodyType,
  ColorFamily,
  FuelType,
  isObjectBodyType,
  ItemType,
  Vehicle,
  VehicleCustomerLink,
  VehicleNote,
  VehicleTimelineEvent,
} from "@/domains/vehicles/types";

export { VehicleValidationError };

type Row = Record<string, unknown>;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const BODY_TYPES = new Set<BodyType>([
  "sedan",
  "coupe",
  "suv",
  "wagon",
  "hatchback",
  "cabrio",
  "van",
  "motorcycle",
  "boat",
  "motorhome",
  "truck",
  "helmet",
  "part",
  "other",
]);
const COLOR_FAMILIES = new Set<ColorFamily>([
  "white",
  "black",
  "grey",
  "silver",
  "blue",
  "red",
  "green",
  "yellow",
  "orange",
  "other",
]);
const FUEL_TYPES = new Set<FuelType>(["gasoline", "diesel", "electric", "hybrid"]);
const NOTE_CATEGORIES = new Set<VehicleNote["category"]>([
  "technical",
  "bodywork",
  "general",
]);

const QUOTE_STATUS_LABELS: Record<string, string> = {
  draft: "Rascunho",
  sent: "Enviado",
  viewed: "Visto",
  approved: "Aprovado",
  rejected: "Rejeitado",
  expired: "Expirado",
};

const WORK_ORDER_STATUS_LABELS: Record<string, string> = {
  draft: "Rascunho",
  in_progress: "Em curso",
  waiting_parts: "A aguardar peças",
  quality_control: "Controlo de qualidade",
  completed: "Concluída",
};

const CHECKIN_STATUS_LABELS: Record<string, string> = {
  draft: "Rascunho",
  completed: "Concluído",
  signed: "Assinado",
};

function statusLabel(labels: Record<string, string>, value: unknown): string {
  const key = String(value);
  return labels[key] ?? key;
}

function assertUuid(value: string, label: string): void {
  if (!UUID_RE.test(value)) {
    throw new VehicleValidationError(`${label} inválido.`);
  }
}

function requiredText(value: unknown, label: string, maxLength: number): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new VehicleValidationError(`${label} é obrigatório.`);
  }
  const text = value.trim();
  if (text.length > maxLength) {
    throw new VehicleValidationError(`${label} excede o limite de ${maxLength} caracteres.`);
  }
  return text;
}

function optionalText(value: unknown, label: string, maxLength: number): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") {
    throw new VehicleValidationError(`${label} inválido.`);
  }
  const text = value.trim();
  if (text.length === 0) return undefined;
  if (text.length > maxLength) {
    throw new VehicleValidationError(`${label} excede o limite de ${maxLength} caracteres.`);
  }
  return text;
}

function iso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function dateOnly(value: unknown): string {
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? "" : workshopDateKey(date);
}

function mapVehicle(row: Row, owner?: Row): Vehicle {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    itemType: row.item_type === "object" ? "object" : "vehicle",
    plateDisplay: row.plate_display ? String(row.plate_display) : "",
    plateNormalized: row.plate_normalized ? String(row.plate_normalized) : "",
    vin: (row.vin as string) ?? undefined,
    make: String(row.make),
    model: String(row.model),
    generationYear:
      row.generation_year != null ? Number(row.generation_year) : new Date().getFullYear(),
    bodyType: row.body_type as BodyType,
    originalColorName: row.original_color_name
      ? String(row.original_color_name)
      : "Por identificar",
    originalColorFamily: (row.original_color_family as ColorFamily) || "other",
    originalColorCode: (row.original_color_code as string) ?? undefined,
    currentMileage:
      row.current_mileage === null || row.current_mileage === undefined
        ? undefined
        : Number(row.current_mileage),
    fuelType: (row.fuel_type as FuelType) ?? undefined,
    notes: (row.notes as string) ?? undefined,
    photoUrl: (row.photo_url as string) ?? undefined,
    status: row.status === "archived" ? "archived" : "active",
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    currentOwner:
      owner && owner.customer_id
        ? {
            customerId: String(owner.customer_id),
            customerName: String(owner.customer_name),
            customerType: owner.customer_type as "individual" | "business",
            since: dateOnly(owner.started_at),
          }
        : undefined,
  };
}

export async function setVehicleArchived(
  organizationId: string,
  vehicleId: string,
  archived: boolean
): Promise<void> {
  assertUuid(organizationId, "Organização");
  assertUuid(vehicleId, "Viatura");
  const { rowCount } = await getDb().query(
    `UPDATE vehicles
     SET status = $3, updated_at = NOW()
     WHERE id = $1 AND organization_id = $2`,
    [vehicleId, organizationId, archived ? "archived" : "active"]
  );
  if (!rowCount) {
    throw new VehicleValidationError("Viatura não encontrada.");
  }
}

const OWNER_JOIN = `
  LEFT JOIN LATERAL (
    SELECT c.id AS customer_id, c.name AS customer_name, c.type AS customer_type, l.started_at
    FROM vehicle_customer_links l
    JOIN customers c ON c.id = l.customer_id AND c.organization_id = v.organization_id
    WHERE l.vehicle_id = v.id AND l.is_current AND l.organization_id = v.organization_id
    LIMIT 1
  ) own ON TRUE`;

export async function listVehicles(
  organizationId: string,
  options: { includeArchived?: boolean } = {}
): Promise<Vehicle[]> {
  assertUuid(organizationId, "Organização");
  const { rows } = await getDb().query<Row>(
    `SELECT v.*, own.customer_id, own.customer_name, own.customer_type, own.started_at
     FROM vehicles v ${OWNER_JOIN}
     WHERE v.organization_id = $1
       ${options.includeArchived ? "" : "AND v.status <> 'archived'"}
     ORDER BY v.created_at DESC`,
    [organizationId]
  );
  return rows.map((r) => mapVehicle(r, r));
}

export async function getVehicleById(
  organizationId: string,
  vehicleId: string
): Promise<Vehicle | null> {
  assertUuid(organizationId, "Organização");
  if (!UUID_RE.test(vehicleId)) return null;
  const { rows } = await getDb().query<Row>(
    `SELECT v.*, own.customer_id, own.customer_name, own.customer_type, own.started_at
     FROM vehicles v ${OWNER_JOIN}
     WHERE v.organization_id = $1 AND v.id = $2`,
    [organizationId, vehicleId]
  );
  if (rows.length === 0) return null;
  return mapVehicle(rows[0], rows[0]);
}

export async function listVehicleFrontCovers(
  organizationId: string
): Promise<Record<string, string>> {
  assertUuid(organizationId, "Organização");
  const { rows } = await getDb().query<Row>(
    `SELECT DISTINCT ON (ch.vehicle_id)
            ch.vehicle_id, p.photo_url
     FROM checkin_photos p
     JOIN checkins ch ON ch.id = p.checkin_id
     WHERE ch.organization_id = $1 AND p.angle = 'front'
     ORDER BY ch.vehicle_id, p.created_at DESC`,
    [organizationId]
  );
  const covers: Record<string, string> = {};
  for (const r of rows) covers[String(r.vehicle_id)] = String(r.photo_url);

  try {
    const coversDir = path.join(process.cwd(), "public", "vehicles", "covers");
    if (fs.existsSync(coversDir)) {
      for (const file of fs.readdirSync(coversDir)) {
        const match = /^([0-9a-f-]{36})\.(webp|jpe?g|png)$/i.exec(file);
        if (match && !covers[match[1]]) {
          covers[match[1]] = `/vehicles/covers/${file}`;
        }
      }
    }
  } catch {
    // Fallback opcional de capas locais
  }

  return covers;
}

export interface VehiclePassportOptions {
  includeFinancials?: boolean;
}

export async function getVehiclePassport(
  organizationId: string,
  vehicleId: string,
  options: VehiclePassportOptions = {}
): Promise<Vehicle | null> {
  assertUuid(organizationId, "Organização");
  const includeFinancials = options.includeFinancials === true;
  const db = getDb();
  const vehicle = await getVehicleById(organizationId, vehicleId);
  if (!vehicle) return null;

  const [
    { rows: links },
    { rows: quoteRows },
    { rows: woRows },
    { rows: checkinRows },
    { rows: warrantyRows },
    { rows: noteRows },
  ] = await Promise.all([
    db.query<Row>(
      `SELECT l.id, l.vehicle_id, l.customer_id, c.name AS customer_name,
              l.relationship_type, l.started_at, l.ended_at, l.is_current
       FROM vehicle_customer_links l
       JOIN customers c ON c.id = l.customer_id AND c.organization_id = $2
       WHERE l.vehicle_id = $1 AND l.organization_id = $2
       ORDER BY l.started_at DESC`,
      [vehicleId, organizationId]
    ),
    db.query<Row>(
      `SELECT q.id, q.quote_number, q.status, q.created_at,
              o.name AS option_name, o.total_with_vat
       FROM quotes q
       LEFT JOIN LATERAL (
         SELECT qo.name, qo.total_with_vat
         FROM quote_options qo
         WHERE qo.quote_id = q.id AND qo.is_recommended
         ORDER BY qo.created_at
         LIMIT 1
       ) o ON TRUE
       WHERE q.vehicle_id = $1 AND q.organization_id = $2
       ORDER BY q.created_at DESC`,
      [vehicleId, organizationId]
    ),
    db.query<Row>(
      `SELECT w.id, w.work_order_number, w.service_title, w.status, w.completed_at,
              w.created_at, qc.status AS qc_status, qc.certificate_number
       FROM work_orders w
       LEFT JOIN LATERAL (
         SELECT qi.status, qi.certificate_number
         FROM qc_inspections qi
         WHERE qi.work_order_id = w.id
         ORDER BY qi.created_at DESC
         LIMIT 1
       ) qc ON TRUE
       WHERE w.vehicle_id = $1 AND w.organization_id = $2
       ORDER BY w.created_at DESC`,
      [vehicleId, organizationId]
    ),
    db.query<Row>(
      `SELECT id, type, mileage, status, created_at
       FROM checkins
       WHERE vehicle_id = $1 AND organization_id = $2
       ORDER BY created_at DESC`,
      [vehicleId, organizationId]
    ),
    db.query<Row>(
      `SELECT id, certificate_number, material_name, warranty_years, starts_at
       FROM warranties
       WHERE vehicle_id = $1 AND organization_id = $2`,
      [vehicleId, organizationId]
    ),
    db.query<Row>(
      `SELECT n.id, n.vehicle_id, n.category, n.content, n.created_at,
              p.name AS author_name
       FROM vehicle_notes n
       LEFT JOIN profiles p ON p.id = n.author_id
       WHERE n.vehicle_id = $1
       ORDER BY n.created_at DESC`,
      [vehicleId]
    ),
  ]);

  vehicle.ownerHistory = links.map<VehicleCustomerLink>((r) => ({
    id: String(r.id),
    vehicleId: String(r.vehicle_id),
    customerId: String(r.customer_id),
    customerName: String(r.customer_name),
    relationshipType: r.relationship_type as VehicleCustomerLink["relationshipType"],
    startedAt: dateOnly(r.started_at),
    endedAt: r.ended_at ? dateOnly(r.ended_at) : undefined,
    isCurrent: Boolean(r.is_current),
  }));

  const events: VehicleTimelineEvent[] = [];

  for (const r of quoteRows) {
    const status = statusLabel(QUOTE_STATUS_LABELS, r.status);
    const optionName = r.option_name ? String(r.option_name) : null;
    const total = r.total_with_vat === null || r.total_with_vat === undefined
      ? null
      : Number(r.total_with_vat);
    const descriptionParts = [optionName ?? "Sem opção recomendada", `estado: ${status}`];
    if (includeFinancials && total !== null && Number.isFinite(total)) {
      descriptionParts.push(formatCurrency(total));
    }
    events.push({
      id: `q-${r.id}`,
      vehicleId,
      type: "quote",
      title: `Orçamento ${r.quote_number}`,
      description: descriptionParts.join(" · "),
      date: iso(r.created_at),
      badgeText: status,
      linkHref: `/quotes/${r.id}`,
    });
  }

  for (const r of woRows) {
    const status = statusLabel(WORK_ORDER_STATUS_LABELS, r.status);
    events.push({
      id: `wo-${r.id}`,
      vehicleId,
      type: "work_order",
      title: `Ordem ${r.work_order_number} — ${r.service_title}`,
      description: `Estado: ${status}`,
      date: iso(r.created_at),
      badgeText: status,
      linkHref: `/production/${r.id}`,
    });
    if (r.qc_status === "passed") {
      events.push({
        id: `qc-${r.id}`,
        vehicleId,
        type: "qc_passed",
        title: "Controlo de Qualidade aprovado",
        description: `Certificado ${r.certificate_number ?? ""}`.trim(),
        date: iso(r.completed_at ?? r.created_at),
        badgeText: "QC",
      });
    }
    if (r.status === "completed") {
      events.push({
        id: `done-${r.id}`,
        vehicleId,
        type: "service_completed",
        title: `Serviço concluído — ${r.service_title}`,
        description: "Trabalho finalizado e pronto para entrega.",
        date: iso(r.completed_at ?? r.created_at),
        badgeText: "Concluído",
      });
    }
  }

  for (const r of checkinRows) {
    const mileage =
      r.mileage === null || r.mileage === undefined ? null : Number(r.mileage);
    const mileageText =
      mileage !== null && Number.isFinite(mileage)
        ? `${mileage.toLocaleString("pt-PT")} km`
        : "Quilometragem não registada";
    const status = statusLabel(CHECKIN_STATUS_LABELS, r.status);
    events.push({
      id: `ck-${r.id}`,
      vehicleId,
      type: "checkin",
      title: r.type === "entry" ? "Check-in de entrada" : "Check-in de saída",
      description: `${mileageText} — ${status}`,
      date: iso(r.created_at),
      badgeText: r.type === "entry" ? "Entrada" : "Saída",
      linkHref: `/checkins/${r.id}`,
    });
  }

  for (const r of warrantyRows) {
    events.push({
      id: `wty-${r.id}`,
      vehicleId,
      type: "warranty_issued",
      title: `Garantia ${r.warranty_years} anos`,
      description: `${r.material_name} — certificado ${r.certificate_number}`,
      date: dateOnly(r.starts_at),
      badgeText: "Garantia",
      linkHref: `/warranties/${r.id}`,
    });
  }

  vehicle.technicalNotes = noteRows.map<VehicleNote>((r) => ({
    id: String(r.id),
    vehicleId: String(r.vehicle_id),
    authorName: (r.author_name as string) ?? "Sistema",
    category: r.category as VehicleNote["category"],
    content: String(r.content),
    createdAt: iso(r.created_at),
  }));
  for (const r of noteRows) {
    const category = r.category as VehicleNote["category"];
    events.push({
      id: `note-${r.id}`,
      vehicleId,
      type: "note_added",
      title:
        category === "technical"
          ? "Diagnóstico Técnico"
          : category === "bodywork"
          ? "Inspeção de Pintura / Carroçaria"
          : "Curadoria de Amostras & Notas",
      description: String(r.content),
      date: iso(r.created_at),
      authorName: (r.author_name as string) ?? "Sistema",
      badgeText: "Nota",
    });
  }

  vehicle.timeline = events.sort((a, b) => b.date.localeCompare(a.date));
  return vehicle;
}

export interface VehicleCreateInput {
  itemType?: ItemType;
  plateDisplay: string;
  plateNormalized: string;
  make: string;
  model: string;
  generationYear: number;
  bodyType: BodyType;
  originalColorName: string;
  originalColorFamily: ColorFamily;
  vin?: string;
  currentMileage?: number;
  fuelType?: FuelType;
  notes?: string;
  customerId?: string;
}

export function resolveVehiclePlate(
  rawPlate: unknown,
  itemType: ItemType,
  bodyType: BodyType
): { displayPlate: string | null; plateNormalized: string | null } {
  const isOptionalPlate = itemType === "object" || bodyType === "boat";
  const text = typeof rawPlate === "string" ? rawPlate.trim() : "";

  if (!isOptionalPlate) {
    const required = requiredText(rawPlate, "A matrícula", 50);
    if (!isValidPlate(required)) {
      throw new VehicleValidationError("A matrícula indicada não é válida.");
    }
    return {
      displayPlate: formatPlateForDisplay(required),
      plateNormalized: normalizePlate(required),
    };
  }

  if (text.length === 0) {
    return { displayPlate: null, plateNormalized: null };
  }
  if (isValidPlate(text)) {
    return {
      displayPlate: formatPlateForDisplay(text),
      plateNormalized: normalizePlate(text),
    };
  }
  const displayPlate = text.slice(0, 50);
  const normalized = normalizePlate(displayPlate);
  return {
    displayPlate,
    plateNormalized: normalized.length > 0 ? normalized : displayPlate.toUpperCase(),
  };
}

export function resolveVehicleGenerationYear(
  rawYear: unknown,
  itemType: ItemType,
  now = new Date()
): number {
  if (itemType === "object") {
    if (
      rawYear === undefined ||
      rawYear === null ||
      rawYear === "" ||
      Number(rawYear) === 0 ||
      Number.isNaN(Number(rawYear))
    ) {
      return now.getFullYear();
    }
  }
  return parseGenerationYear(rawYear, now);
}

export async function createVehicle(
  organizationId: string,
  input: VehicleCreateInput
): Promise<Vehicle> {
  assertUuid(organizationId, "Organização");

  if (!BODY_TYPES.has(input.bodyType)) {
    throw new VehicleValidationError("Tipo de carroçaria inválido.");
  }
  const itemType: ItemType =
    input.itemType ?? (isObjectBodyType(input.bodyType) ? "object" : "vehicle");

  const { displayPlate, plateNormalized } = resolveVehiclePlate(
    input.plateDisplay,
    itemType,
    input.bodyType
  );
  const make = requiredText(input.make, "A marca", 100);
  const model = requiredText(input.model, "O modelo", 100);
  const generationYear = resolveVehicleGenerationYear(input.generationYear, itemType);
  const originalColorName =
    optionalText(input.originalColorName, "O nome da cor", 100) ?? "Por identificar";
  const colorFamily: ColorFamily = input.originalColorFamily || "other";
  if (!COLOR_FAMILIES.has(colorFamily)) {
    throw new VehicleValidationError("Família de cor inválida.");
  }
  const vin = parseOptionalVin(input.vin);
  const currentMileage = parseMileage(input.currentMileage);
  let fuelType: FuelType | undefined;
  if (input.fuelType !== undefined && input.fuelType !== null && String(input.fuelType) !== "") {
    if (!FUEL_TYPES.has(input.fuelType)) {
      throw new VehicleValidationError("Tipo de combustível inválido.");
    }
    fuelType = input.fuelType;
  }
  const notes = optionalText(input.notes, "As notas", 5000);
  const customerId = input.customerId?.trim() || undefined;
  if (customerId) assertUuid(customerId, "Cliente");

  const db = getDb();
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    if (customerId) {
      const { rows: customerRows } = await client.query<{ id: string }>(
        `SELECT id FROM customers WHERE id = $1 AND organization_id = $2 FOR SHARE`,
        [customerId, organizationId]
      );
      if (customerRows.length === 0) {
        throw new VehicleValidationError("O cliente indicado não pertence a esta organização.");
      }
    }

    const { rows } = await client.query<Row>(
      `INSERT INTO vehicles
        (organization_id, item_type, plate_display, plate_normalized, vin, make, model, generation_year,
         body_type, original_color_name, original_color_family, current_mileage, fuel_type, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
      [
        organizationId,
        itemType,
        displayPlate,
        plateNormalized,
        vin ?? null,
        make,
        model,
        generationYear,
        input.bodyType,
        originalColorName,
        colorFamily,
        currentMileage ?? null,
        fuelType ?? null,
        notes ?? null,
      ]
    );
    const vehicleId = String(rows[0].id);
    if (customerId) {
      await client.query(
        `INSERT INTO vehicle_customer_links
          (organization_id, vehicle_id, customer_id, relationship_type, is_current)
         VALUES ($1,$2,$3,'owner',TRUE)`,
        [organizationId, vehicleId, customerId]
      );
    }
    await client.query("COMMIT");
    const vehicle = await getVehicleById(organizationId, vehicleId);
    if (!vehicle) {
      throw new VehicleValidationError("Não foi possível confirmar a viatura criada.");
    }
    return vehicle;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

export async function updateVehicle(
  organizationId: string,
  vehicleId: string,
  input: Partial<VehicleCreateInput> & { itemType?: ItemType }
): Promise<Vehicle> {
  assertUuid(organizationId, "Organização");
  assertUuid(vehicleId, "Viatura");

  const existing = await getVehicleById(organizationId, vehicleId);
  if (!existing) {
    throw new VehicleValidationError("Viatura não encontrada.");
  }

  const bodyType = input.bodyType ?? existing.bodyType;
  if (!BODY_TYPES.has(bodyType)) {
    throw new VehicleValidationError("Tipo de carroçaria inválido.");
  }
  const itemType: ItemType =
    input.itemType ??
    (isObjectBodyType(bodyType) ? "object" : existing.itemType ?? "vehicle");

  const rawPlate =
    input.plateDisplay !== undefined ? input.plateDisplay : existing.plateDisplay;
  const { displayPlate, plateNormalized } = resolveVehiclePlate(
    rawPlate,
    itemType,
    bodyType
  );

  const make = requiredText(input.make ?? existing.make, "A marca", 100);
  const model = requiredText(input.model ?? existing.model, "O modelo", 100);
  const rawYear =
    input.generationYear !== undefined ? input.generationYear : existing.generationYear;
  const generationYear = resolveVehicleGenerationYear(rawYear, itemType);

  const originalColorName =
    optionalText(
      input.originalColorName !== undefined
        ? input.originalColorName
        : existing.originalColorName,
      "O nome da cor",
      100
    ) ?? "Por identificar";

  const colorFamily: ColorFamily =
    input.originalColorFamily ?? existing.originalColorFamily ?? "other";
  if (!COLOR_FAMILIES.has(colorFamily)) {
    throw new VehicleValidationError("Família de cor inválida.");
  }

  const vin = input.vin !== undefined ? parseOptionalVin(input.vin) : existing.vin;
  const currentMileage =
    input.currentMileage !== undefined
      ? parseMileage(input.currentMileage)
      : existing.currentMileage;

  let fuelType: FuelType | undefined;
  const rawFuel = input.fuelType !== undefined ? input.fuelType : existing.fuelType;
  if (rawFuel !== undefined && rawFuel !== null && String(rawFuel) !== "") {
    if (!FUEL_TYPES.has(rawFuel)) {
      throw new VehicleValidationError("Tipo de combustível inválido.");
    }
    fuelType = rawFuel;
  }

  const notes =
    input.notes !== undefined
      ? optionalText(input.notes, "As notas", 5000)
      : existing.notes;

  const hasCustomerField = "customerId" in input;
  const customerId = hasCustomerField
    ? input.customerId?.trim() || undefined
    : existing.currentOwner?.customerId;
  if (customerId) assertUuid(customerId, "Cliente");

  const db = getDb();
  const client = await db.connect();
  try {
    await client.query("BEGIN");

    if (hasCustomerField && customerId !== existing.currentOwner?.customerId) {
      if (customerId) {
        const { rows: customerRows } = await client.query<{ id: string }>(
          `SELECT id FROM customers WHERE id = $1 AND organization_id = $2 FOR SHARE`,
          [customerId, organizationId]
        );
        if (customerRows.length === 0) {
          throw new VehicleValidationError(
            "O cliente indicado não pertence a esta organização."
          );
        }
      }
      await client.query(
        `UPDATE vehicle_customer_links
         SET is_current = FALSE, ended_at = NOW()
         WHERE vehicle_id = $1 AND organization_id = $2 AND is_current = TRUE`,
        [vehicleId, organizationId]
      );
      if (customerId) {
        await client.query(
          `INSERT INTO vehicle_customer_links
            (organization_id, vehicle_id, customer_id, relationship_type, is_current)
           VALUES ($1,$2,$3,'owner',TRUE)`,
          [organizationId, vehicleId, customerId]
        );
      }
    }

    await client.query(
      `UPDATE vehicles
       SET item_type = $3,
           plate_display = $4,
           plate_normalized = $5,
           vin = $6,
           make = $7,
           model = $8,
           generation_year = $9,
           body_type = $10,
           original_color_name = $11,
           original_color_family = $12,
           current_mileage = $13,
           fuel_type = $14,
           notes = $15,
           updated_at = NOW()
       WHERE organization_id = $1 AND id = $2`,
      [
        organizationId,
        vehicleId,
        itemType,
        displayPlate,
        plateNormalized,
        vin ?? null,
        make,
        model,
        generationYear,
        bodyType,
        originalColorName,
        colorFamily,
        currentMileage ?? null,
        fuelType ?? null,
        notes ?? null,
      ]
    );

    await client.query("COMMIT");
    const updated =
      (await getVehiclePassport(organizationId, vehicleId)) ??
      (await getVehicleById(organizationId, vehicleId));
    if (!updated) {
      throw new VehicleValidationError("Não foi possível confirmar a viatura atualizada.");
    }
    return updated;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

export async function addVehicleNote(
  organizationId: string,
  vehicleId: string,
  input: {
    category: "technical" | "bodywork" | "general";
    content: string;
    authorId?: string;
    authorName?: string;
  }
): Promise<VehicleNote> {
  assertUuid(organizationId, "Organização");
  assertUuid(vehicleId, "Viatura");

  if (!NOTE_CATEGORIES.has(input.category)) {
    throw new VehicleValidationError("Categoria de nota inválida.");
  }
  const content = requiredText(input.content, "O conteúdo da nota", 3000);
  const authorId = input.authorId?.trim() || undefined;
  if (authorId) {
    assertUuid(authorId, "Autor");
  }

  const existing = await getVehicleById(organizationId, vehicleId);
  if (!existing) {
    throw new VehicleValidationError("Viatura não encontrada.");
  }

  const { rows } = await getDb().query<Row>(
    `INSERT INTO vehicle_notes (vehicle_id, author_id, category, content)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [vehicleId, authorId ?? null, input.category, content]
  );

  const row = rows[0];
  if (!row) {
    throw new VehicleValidationError("Não foi possível registar a nota da viatura.");
  }

  return {
    id: String(row.id),
    vehicleId: String(row.vehicle_id),
    authorName: input.authorName?.trim() || "Sistema",
    category: row.category as VehicleNote["category"],
    content: String(row.content),
    createdAt: iso(row.created_at),
  };
}

export async function deleteVehicleNote(
  organizationId: string,
  vehicleId: string,
  noteId: string
): Promise<void> {
  assertUuid(organizationId, "Organização");
  assertUuid(vehicleId, "Viatura");
  assertUuid(noteId, "Nota");

  const { rowCount } = await getDb().query(
    `DELETE FROM vehicle_notes
     WHERE id = $1
       AND vehicle_id = $2
       AND EXISTS (
         SELECT 1 FROM vehicles v WHERE v.id = $2 AND v.organization_id = $3
       )`,
    [noteId, vehicleId, organizationId]
  );
  if (!rowCount) {
    throw new VehicleValidationError("Nota técnica não encontrada.");
  }
}
