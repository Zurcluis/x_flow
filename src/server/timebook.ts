import type { PoolClient } from "pg";
import { getDb, waitForBootstrap } from "@/lib/db";
import {
  buildTimeBookModels,
  derivePanelStatus,
  type TimeBookEntryRow,
  type TimeBookPanelRow,
} from "@/domains/timebook/benchmarks";
import {
  buildWeeklyForecast,
  weekMondayKey,
  type ScheduleAppointmentItem,
  type WeeklyForecastSummary,
} from "@/domains/timebook/forecast";
import {
  addCivilDays,
  civilDateFromKey,
  civilDateKey,
  todayWorkshopDateKey,
  workshopIsoFromWallTime,
} from "@/domains/calendar/datetime";
import { isPanelCodeForBodyType, panelLabel } from "@/domains/timebook/panels";
import type {
  PanelPhaseKey,
  PanelProgress,
  PanelTimeEntry,
  RunningPanelTimerInfo,
  TrackableWorkOrder,
  VehicleTimeBookModel,
  WorkOrderPanelBoard,
  WorkshopClockEntry,
  WorkshopClockSummary,
} from "@/domains/timebook/types";

type Row = Record<string, unknown>;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const APPT_PREFIX = "appt:";

export const PANEL_PHASE_KEYS: readonly PanelPhaseKey[] = [
  "prep_decontamination",
  "disassembly",
  "film_cutting",
  "application",
  "assembly",
  "thermal_cure",
  "detailing_finish",
  "quality_control",
];

const ACTIVE_WO_STATUSES = ["draft", "in_progress", "waiting_parts", "quality_control"];
const TRACKABLE_WO_STATUSES = [...ACTIVE_WO_STATUSES, "completed"];
const TRACKABLE_APPT_STATUSES = ["scheduled", "confirmed", "in_progress", "completed"];

function assertUuid(value: string, label: string): void {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
    throw new Error(`${label} inválido.`);
  }
}

function parseJobRef(jobId: string): { kind: "wo"; id: string } | { kind: "appt"; id: string } {
  if (typeof jobId === "string" && jobId.startsWith(APPT_PREFIX)) {
    const id = jobId.slice(APPT_PREFIX.length);
    assertUuid(id, "Marcação");
    return { kind: "appt", id };
  }
  assertUuid(jobId, "Ordem de trabalho");
  return { kind: "wo", id: jobId };
}

function assertPhaseKey(value: string): asserts value is PanelPhaseKey {
  if (!PANEL_PHASE_KEYS.includes(value as PanelPhaseKey)) throw new Error("Fase inválida.");
}

function iso(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function cleanName(value: string): string {
  const name = (value ?? "").trim().slice(0, 100);
  if (!name) throw new Error("Técnico inválido.");
  return name;
}

const IGNORED_NOTE_HEADERS = new Set(["EXTERIOR", "INTERIOR", "DESCRIÇÃO", "DESCRICAO"]);

function extractServiceTitle(notes: unknown, quoteOptionTitle: unknown): string {
  const fromQuote = typeof quoteOptionTitle === "string" ? quoteOptionTitle.trim() : "";
  if (fromQuote) return fromQuote.slice(0, 120);
  if (typeof notes === "string") {
    const firstLine = notes
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-•*\s]+/, "").trim())
      .find((line) => line.length > 0 && !IGNORED_NOTE_HEADERS.has(line.toUpperCase()));
    if (firstLine) return firstLine.slice(0, 120);
  }
  return "Serviço em Agenda";
}

function errorMessage(e: unknown, fallback: string): string {
  if (e && typeof e === "object" && "code" in e && (e as { code?: string }).code === "23505") {
    return "Já existe um cronómetro a correr nesta peça.";
  }
  return e instanceof Error ? e.message : fallback;
}

// ─── Biblioteca de benchmarks ────────────────────────────────────────────────

export async function listTimeBookBenchmarks(
  organizationId: string
): Promise<VehicleTimeBookModel[]> {
  const db = getDb();
  const [phaseResult, panelResult] = await Promise.all([
    db.query<Row>(
      `SELECT v.make, v.model, v.generation_year, v.body_type,
              v.id AS vehicle_id, w.service_title, w.id AS work_order_id, w.estimated_hours,
              te.phase_key, te.hours_spent, te.notes, te.created_at
       FROM work_order_time_entries te
       JOIN work_orders w ON w.id = te.work_order_id
       JOIN vehicles v ON v.id = w.vehicle_id
       WHERE w.organization_id = $1 AND w.status = 'completed'
         AND v.organization_id = w.organization_id
       ORDER BY v.make, v.model, v.generation_year, v.body_type, w.service_title, w.id, te.phase_key`,
      [organizationId]
    ),
    db.query<Row>(
      `SELECT v.make, v.model, v.generation_year, v.body_type,
              v.id AS vehicle_id, w.service_title, w.id AS work_order_id, w.estimated_hours,
              te.panel_code, SUM(te.minutes) AS minutes,
              MAX(COALESCE(te.ended_at, te.created_at)) AS recorded_at
       FROM work_order_panel_time_entries te
       JOIN work_order_panels p
         ON p.work_order_id = te.work_order_id
        AND p.panel_code = te.panel_code
        AND p.organization_id = te.organization_id
        AND p.status = 'completed'
        JOIN work_orders w ON w.id = te.work_order_id AND w.organization_id = te.organization_id
        JOIN vehicles v ON v.id = w.vehicle_id AND v.organization_id = w.organization_id
        WHERE te.organization_id = $1 AND te.minutes IS NOT NULL AND w.status = 'completed'
        GROUP BY v.make, v.model, v.generation_year, v.body_type, v.id,
                w.service_title, w.id, w.estimated_hours, te.panel_code`,
      [organizationId]
    ),
  ]);

  const entries: TimeBookEntryRow[] = phaseResult.rows.map((row) => ({
    make: String(row.make),
    model: String(row.model),
    generationYear: Number(row.generation_year ?? 0),
    bodyType: String(row.body_type ?? ""),
    vehicleId: String(row.vehicle_id),
    serviceTitle: String(row.service_title ?? ""),
    workOrderId: String(row.work_order_id),
    estimatedHours: Number(row.estimated_hours ?? 0),
    phaseKey: String(row.phase_key),
    hoursSpent: Number(row.hours_spent ?? 0),
    notes: (row.notes as string | null) ?? null,
    createdAt: iso(row.created_at),
  }));

  const panelRows: TimeBookPanelRow[] = panelResult.rows.map((row) => ({
    make: String(row.make),
    model: String(row.model),
    generationYear: Number(row.generation_year ?? 0),
    bodyType: String(row.body_type ?? ""),
    vehicleId: String(row.vehicle_id),
    serviceTitle: String(row.service_title ?? ""),
    workOrderId: String(row.work_order_id),
    estimatedHours: Number(row.estimated_hours ?? 0),
    panelCode: String(row.panel_code),
    minutes: Number(row.minutes ?? 0),
    recordedAt: iso(row.recorded_at),
  }));

  return buildTimeBookModels(entries, panelRows);
}

// ─── Viaturas na Agenda + Obras em curso ─────────────────────────────────────

function mapAgendaRow(row: Row): TrackableWorkOrder {
  const workOrderId = row.wo_id ? String(row.wo_id) : null;
  const appointmentId = String(row.appointment_id);
  const serviceTitle = row.wo_service_title
    ? String(row.wo_service_title)
    : extractServiceTitle(row.notes, row.quote_option_title);

  return {
    id: workOrderId ?? `${APPT_PREFIX}${appointmentId}`,
    workOrderId,
    appointmentId,
    source: "agenda",
    workOrderNumber: row.work_order_number ? String(row.work_order_number) : "Agenda",
    serviceTitle,
    status: String(row.wo_status ?? row.appointment_status ?? "scheduled"),
    estimatedHours: Number(row.wo_estimated_hours ?? row.estimated_hours ?? 0),
    startTime: iso(row.start_time),
    endTime: iso(row.end_time),
    vehicleId: String(row.vehicle_id),
    make: String(row.make ?? ""),
    model: String(row.model ?? ""),
    generationYear: Number(row.generation_year ?? 0),
    bodyType: String(row.body_type ?? ""),
    plateDisplay: String(row.plate_display ?? ""),
  };
}

function mapWorkOrderRow(row: Row): TrackableWorkOrder {
  const id = String(row.id);
  return {
    id,
    workOrderId: id,
    appointmentId: null,
    source: "production",
    workOrderNumber: String(row.work_order_number ?? ""),
    serviceTitle: String(row.service_title ?? ""),
    status: String(row.status ?? ""),
    estimatedHours: Number(row.estimated_hours ?? 0),
    startTime: null,
    endTime: null,
    vehicleId: String(row.vehicle_id),
    make: String(row.make ?? ""),
    model: String(row.model ?? ""),
    generationYear: Number(row.generation_year ?? 0),
    bodyType: String(row.body_type ?? ""),
    plateDisplay: String(row.plate_display ?? ""),
  };
}

/**
 * Lista primeiro as viaturas ativas na Agenda (em curso, hoje ou próximas),
 * associando a obra em curso quando já existe, e acrescenta eventuais obras
 * de produção sem marcação na Agenda.
 */
export async function listTrackableWorkOrders(
  organizationId: string
): Promise<TrackableWorkOrder[]> {
  const db = getDb();
  const [{ rows: agendaRows }, { rows: woRows }] = await Promise.all([
    db.query<Row>(
      `SELECT a.id AS appointment_id, a.status AS appointment_status,
              a.start_time, a.end_time, a.estimated_hours, a.notes, a.vehicle_id,
              v.make, v.model, v.generation_year, v.body_type, v.plate_display,
              qo.name AS quote_option_title,
              wo.id AS wo_id, wo.work_order_number, wo.service_title AS wo_service_title,
              wo.status AS wo_status, wo.estimated_hours AS wo_estimated_hours
       FROM appointments a
       JOIN vehicles v ON v.id = a.vehicle_id AND v.organization_id = a.organization_id
       LEFT JOIN quotes q ON q.id = a.quote_id AND q.organization_id = a.organization_id
       LEFT JOIN quote_options qo ON qo.id = q.selected_option_id
       LEFT JOIN LATERAL (
         SELECT w.id, w.work_order_number, w.service_title, w.status, w.estimated_hours
         FROM work_orders w
         WHERE w.organization_id = a.organization_id
           AND w.vehicle_id = a.vehicle_id
           AND w.status = ANY($3::text[])
         ORDER BY
           CASE WHEN w.status = 'completed' THEN 1 ELSE 0 END,
           w.updated_at DESC NULLS LAST, w.created_at DESC
         LIMIT 1
       ) wo ON TRUE
       WHERE a.organization_id = $1
         AND a.vehicle_id IS NOT NULL
         AND v.status = 'active'
         AND (
           a.status IN ('scheduled', 'confirmed', 'in_progress')
           OR (a.status = 'completed' AND a.start_time >= NOW() - INTERVAL '90 days')
         )
         AND a.status = ANY($2::text[])
       ORDER BY
         CASE
           WHEN a.status = 'in_progress' THEN 0
           WHEN a.start_time <= NOW() AND a.end_time >= NOW() AND a.status <> 'completed' THEN 1
           WHEN a.start_time > NOW() AND a.status <> 'completed' THEN 2
           WHEN a.status <> 'completed' THEN 3
           ELSE 4
         END,
         ABS(EXTRACT(EPOCH FROM (a.start_time - NOW()))) ASC
       LIMIT 100`,
      [organizationId, TRACKABLE_APPT_STATUSES, TRACKABLE_WO_STATUSES]
    ),
    db.query<Row>(
      `SELECT w.id, w.work_order_number, w.service_title, w.status, w.estimated_hours, w.vehicle_id,
              v.make, v.model, v.generation_year, v.body_type, v.plate_display
       FROM work_orders w
       JOIN vehicles v ON v.id = w.vehicle_id AND v.organization_id = w.organization_id
       WHERE w.organization_id = $1
         AND v.status = 'active'
         AND (
           w.status = ANY($2::text[])
           OR (w.status = 'completed' AND w.updated_at >= NOW() - INTERVAL '90 days')
         )
       ORDER BY
         CASE WHEN w.status = 'completed' THEN 1 ELSE 0 END,
         w.updated_at DESC NULLS LAST, w.created_at DESC
       LIMIT 100`,
      [organizationId, ACTIVE_WO_STATUSES]
    ),
  ]);

  const results: TrackableWorkOrder[] = [];
  const seenVehicles = new Set<string>();

  for (const row of agendaRows) {
    const item = mapAgendaRow(row);
    if (seenVehicles.has(item.vehicleId)) continue;
    seenVehicles.add(item.vehicleId);
    results.push(item);
  }

  for (const row of woRows) {
    const item = mapWorkOrderRow(row);
    if (seenVehicles.has(item.vehicleId)) continue;
    seenVehicles.add(item.vehicleId);
    results.push(item);
  }

  return results;
}

function mapEntry(row: Row): PanelTimeEntry {
  return {
    id: String(row.id),
    panelCode: String(row.panel_code),
    phaseKey: String(row.phase_key) as PanelPhaseKey,
    source: row.source === "timer" ? "timer" : "manual",
    startedAt: iso(row.started_at),
    endedAt: iso(row.ended_at),
    minutes: row.minutes === null || row.minutes === undefined ? null : Number(row.minutes),
    technicianName: String(row.technician_name ?? ""),
    notes: (row.notes as string | null) ?? null,
    createdAt: iso(row.created_at) ?? new Date().toISOString(),
  };
}

async function loadPanelsForWorkOrder(
  organizationId: string,
  workOrderId: string
): Promise<PanelProgress[]> {
  const db = getDb();
  const [{ rows: statusRows }, { rows: entryRows }] = await Promise.all([
    db.query<Row>(
      `SELECT panel_code, status, completed_at
       FROM work_order_panels
       WHERE work_order_id = $1 AND organization_id = $2`,
      [workOrderId, organizationId]
    ),
    db.query<Row>(
      `SELECT id, panel_code, phase_key, source, started_at, ended_at, minutes,
              technician_name, notes, created_at
       FROM work_order_panel_time_entries
       WHERE work_order_id = $1 AND organization_id = $2
       ORDER BY created_at DESC`,
      [workOrderId, organizationId]
    ),
  ]);

  const entriesByPanel = new Map<string, PanelTimeEntry[]>();
  for (const row of entryRows) {
    const entry = mapEntry(row);
    const list = entriesByPanel.get(entry.panelCode) ?? [];
    list.push(entry);
    entriesByPanel.set(entry.panelCode, list);
  }
  const statusByPanel = new Map<string, Row>();
  for (const row of statusRows) statusByPanel.set(String(row.panel_code), row);

  const codes = new Set<string>([...entriesByPanel.keys(), ...statusByPanel.keys()]);
  return [...codes].map((panelCode) => {
    const entries = entriesByPanel.get(panelCode) ?? [];
    const statusRow = statusByPanel.get(panelCode);
    const completed = statusRow?.status === "completed";
    const derived = derivePanelStatus(entries, completed);
    return {
      panelCode,
      status: derived.status,
      totalMinutes: derived.totalMinutes,
      runningEntryId: derived.running?.id ?? null,
      runningStartedAt: derived.running?.startedAt ?? null,
      completedAt: completed ? iso(statusRow?.completed_at) : null,
      entries,
    };
  });
}

export async function getWorkOrderPanelBoard(
  organizationId: string,
  jobId: string
): Promise<WorkOrderPanelBoard | null> {
  let ref: ReturnType<typeof parseJobRef>;
  try {
    ref = parseJobRef(jobId);
  } catch {
    return null;
  }

  const db = getDb();

  if (ref.kind === "appt") {
    const { rows } = await db.query<Row>(
      `SELECT a.id AS appointment_id, a.status AS appointment_status,
              a.start_time, a.end_time, a.estimated_hours, a.notes, a.vehicle_id,
              v.make, v.model, v.generation_year, v.body_type, v.plate_display,
              qo.name AS quote_option_title,
              wo.id AS wo_id, wo.work_order_number, wo.service_title AS wo_service_title,
              wo.status AS wo_status, wo.estimated_hours AS wo_estimated_hours, NOW() AS server_now
       FROM appointments a
       JOIN vehicles v ON v.id = a.vehicle_id AND v.organization_id = a.organization_id
       LEFT JOIN quotes q ON q.id = a.quote_id AND q.organization_id = a.organization_id
       LEFT JOIN quote_options qo ON qo.id = q.selected_option_id
       LEFT JOIN LATERAL (
         SELECT w.id, w.work_order_number, w.service_title, w.status, w.estimated_hours
         FROM work_orders w
         WHERE w.organization_id = a.organization_id
           AND w.vehicle_id = a.vehicle_id
           AND w.status = ANY($3::text[])
         ORDER BY w.updated_at DESC NULLS LAST, w.created_at DESC
         LIMIT 1
       ) wo ON TRUE
       WHERE a.id = $1 AND a.organization_id = $2`,
      [ref.id, organizationId, TRACKABLE_WO_STATUSES]
    );
    if (rows.length === 0) return null;

    const workOrder = mapAgendaRow(rows[0]);
    const panels = workOrder.workOrderId
      ? await loadPanelsForWorkOrder(organizationId, workOrder.workOrderId)
      : [];

    return {
      workOrder,
      panels,
      serverNow: iso(rows[0].server_now) ?? new Date().toISOString(),
    };
  }

  const { rows: orders } = await db.query<Row>(
    `SELECT w.id, w.work_order_number, w.service_title, w.status, w.estimated_hours, w.vehicle_id,
            v.make, v.model, v.generation_year, v.body_type, v.plate_display, NOW() AS server_now
     FROM work_orders w
     JOIN vehicles v ON v.id = w.vehicle_id AND v.organization_id = w.organization_id
     WHERE w.id = $1 AND w.organization_id = $2`,
    [ref.id, organizationId]
  );
  if (orders.length === 0) return null;

  const panels = await loadPanelsForWorkOrder(organizationId, ref.id);
  return {
    workOrder: mapWorkOrderRow(orders[0]),
    panels,
    serverNow: iso(orders[0].server_now) ?? new Date().toISOString(),
  };
}

// ─── Capacidade semanal (Agenda) ─────────────────────────────────────────────

export async function getWeeklyForecastForTimeBook(
  organizationId: string,
  referenceDateKey?: string
): Promise<WeeklyForecastSummary> {
  assertUuid(organizationId, "Organização");
  const baseKey =
    referenceDateKey && /^\d{4}-\d{2}-\d{2}$/.test(referenceDateKey)
      ? referenceDateKey
      : todayWorkshopDateKey();
  const mondayKey = weekMondayKey(baseKey);
  const nextMondayKey = civilDateKey(addCivilDays(civilDateFromKey(mondayKey), 7));

  const startIso = workshopIsoFromWallTime(mondayKey, "00:00") ?? `${mondayKey}T00:00:00Z`;
  const endIso = workshopIsoFromWallTime(nextMondayKey, "00:00") ?? `${nextMondayKey}T00:00:00Z`;

  const { rows } = await getDb().query<Row>(
    `SELECT a.id, a.status, a.start_time, a.end_time, a.estimated_hours, a.notes,
            v.make, v.model, qo.name AS quote_option_title
     FROM appointments a
     LEFT JOIN vehicles v ON v.id = a.vehicle_id AND v.organization_id = a.organization_id
     LEFT JOIN quotes q ON q.id = a.quote_id AND q.organization_id = a.organization_id
     LEFT JOIN quote_options qo ON qo.id = q.selected_option_id
     WHERE a.organization_id = $1
       AND (v.id IS NULL OR v.status = 'active')
       AND a.status NOT IN ('cancelled', 'no_show')
       AND a.end_time > $2
       AND a.start_time < $3
     ORDER BY a.start_time ASC`,
    [organizationId, startIso, endIso]
  );

  const items: ScheduleAppointmentItem[] = rows.map((row) => {
    const vehicleLabel =
      row.make && row.model ? `${String(row.make)} ${String(row.model)}` : null;
    const service = extractServiceTitle(row.notes, row.quote_option_title);
    const label = vehicleLabel ? `${vehicleLabel} — ${service}` : service;
    return {
      id: String(row.id),
      label,
      status: String(row.status ?? "scheduled"),
      startTime: iso(row.start_time) ?? startIso,
      endTime: iso(row.end_time) ?? endIso,
      estimatedHours: Number(row.estimated_hours ?? 0),
    };
  });

  return buildWeeklyForecast(mondayKey, items);
}

// ─── Picar o ponto (presença na oficina) ─────────────────────────────────────

function mapClockEntry(row: Row): WorkshopClockEntry {
  return {
    id: String(row.id),
    personName: String(row.person_name ?? ""),
    clockInAt: iso(row.clock_in_at) ?? new Date().toISOString(),
    clockOutAt: iso(row.clock_out_at),
    minutes: row.minutes === null || row.minutes === undefined ? null : Number(row.minutes),
    notes: (row.notes as string | null) ?? null,
  };
}

export async function getWorkshopClockSummary(
  organizationId: string,
  profileId: string
): Promise<WorkshopClockSummary> {
  assertUuid(organizationId, "Organização");
  assertUuid(profileId, "Perfil");

  const todayKey = todayWorkshopDateKey();
  const mondayKey = weekMondayKey(todayKey);
  const todayStartIso = workshopIsoFromWallTime(todayKey, "00:00") ?? `${todayKey}T00:00:00Z`;
  const weekStartIso = workshopIsoFromWallTime(mondayKey, "00:00") ?? `${mondayKey}T00:00:00Z`;

  const db = getDb();
  const [{ rows: recentRows }, { rows: totalsRows }] = await Promise.all([
    db.query<Row>(
      `SELECT id, person_name, clock_in_at, clock_out_at, minutes, notes, NOW() AS server_now
       FROM workshop_time_clock_entries
       WHERE organization_id = $1 AND profile_id = $2
       ORDER BY clock_in_at DESC
       LIMIT 10`,
      [organizationId, profileId]
    ),
    db.query<Row>(
      `SELECT
         COALESCE(SUM(minutes) FILTER (WHERE clock_in_at >= $3 AND minutes IS NOT NULL), 0) AS today_minutes,
         COALESCE(SUM(minutes) FILTER (WHERE clock_in_at >= $4 AND minutes IS NOT NULL), 0) AS week_minutes,
         NOW() AS server_now
       FROM workshop_time_clock_entries
       WHERE organization_id = $1 AND profile_id = $2`,
      [organizationId, profileId, todayStartIso, weekStartIso]
    ),
  ]);

  const recentEntries = recentRows.map(mapClockEntry);
  const openEntry = recentEntries.find((entry) => entry.clockOutAt === null) ?? null;

  return {
    openEntry,
    todayMinutes: Math.round(Number(totalsRows[0]?.today_minutes ?? 0) * 100) / 100,
    weekMinutes: Math.round(Number(totalsRows[0]?.week_minutes ?? 0) * 100) / 100,
    recentEntries,
    serverNow:
      iso(recentRows[0]?.server_now ?? totalsRows[0]?.server_now) ?? new Date().toISOString(),
  };
}

export async function clockInWorkshop(
  organizationId: string,
  profileId: string,
  personName: string,
  notes?: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    assertUuid(organizationId, "Organização");
    assertUuid(profileId, "Perfil");
    const name = cleanName(personName);
    const note = notes?.trim().slice(0, 300) || null;
    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO workshop_time_clock_entries
           (organization_id, profile_id, person_name, clock_in_at, notes)
         VALUES ($1, $2, $3, NOW(), $4)`,
        [organizationId, profileId, name, note]
      );
    });
    return { ok: true };
  } catch (e) {
    if (e && typeof e === "object" && "code" in e && (e as { code?: string }).code === "23505") {
      return { ok: false, error: "Já picaste a entrada. Pica a saída primeiro." };
    }
    return { ok: false, error: e instanceof Error ? e.message : "Erro ao picar entrada." };
  }
}

export async function clockOutWorkshop(
  organizationId: string,
  profileId: string,
  notes?: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    assertUuid(organizationId, "Organização");
    assertUuid(profileId, "Perfil");
    const note = notes?.trim().slice(0, 300) || null;
    await withTransaction(async (client) => {
      const { rows } = await client.query<Row>(
        `SELECT id
         FROM workshop_time_clock_entries
         WHERE organization_id = $1 AND profile_id = $2 AND clock_out_at IS NULL
         FOR UPDATE`,
        [organizationId, profileId]
      );
      if (rows.length === 0) {
        throw new Error("Não tens nenhuma entrada em aberto para picar saída.");
      }
      await client.query(
        `UPDATE workshop_time_clock_entries
         SET clock_out_at = NOW(),
             minutes = LEAST(GREATEST(ROUND((EXTRACT(EPOCH FROM (NOW() - clock_in_at)) / 60)::numeric, 2), 0), 1440),
             notes = COALESCE($3, notes),
             updated_at = NOW()
         WHERE id = $1 AND organization_id = $2`,
        [String(rows[0].id), organizationId, note]
      );
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro ao picar saída." };
  }
}

export async function deleteWorkshopClockEntry(
  organizationId: string,
  profileId: string,
  entryId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    assertUuid(organizationId, "Organização");
    assertUuid(profileId, "Perfil");
    assertUuid(entryId, "Registo");
    await withTransaction(async (client) => {
      const { rows } = await client.query<Row>(
        `DELETE FROM workshop_time_clock_entries
         WHERE id = $1 AND organization_id = $2 AND profile_id = $3
         RETURNING id`,
        [entryId, organizationId, profileId]
      );
      if (rows.length === 0) throw new Error("Registo de ponto não encontrado.");
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro ao apagar registo." };
  }
}

// ─── Mutações ────────────────────────────────────────────────────────────────

async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getDb().connect();
  try {
    await waitForBootstrap(client);
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/**
 * Resolve ou cria (de forma preguiçosa) uma ordem de trabalho em curso para
 * uma viatura da Agenda, bloqueia-a e valida a peça para a sua carroçaria.
 */
async function resolveOrCreateWorkOrder(
  client: PoolClient,
  organizationId: string,
  jobId: string,
  panelCode?: string
): Promise<string> {
  assertUuid(organizationId, "Organização");
  const ref = parseJobRef(jobId);

  if (ref.kind === "wo") {
    const { rows } = await client.query<Row>(
      `SELECT w.status, v.body_type
       FROM work_orders w
       JOIN vehicles v ON v.id = w.vehicle_id AND v.organization_id = w.organization_id
       WHERE w.id = $1 AND w.organization_id = $2
       FOR UPDATE OF w`,
      [ref.id, organizationId]
    );
    if (rows.length === 0) throw new Error("Ordem de trabalho não encontrada.");
    if (panelCode !== undefined && !isPanelCodeForBodyType(String(rows[0].body_type), panelCode)) {
      throw new Error("Peça inválida para este tipo de viatura.");
    }
    return ref.id;
  }

  // Origem na Agenda: bloqueia a marcação e garante uma work_order ativa.
  const { rows: appts } = await client.query<Row>(
    `SELECT a.id, a.vehicle_id, a.customer_id, a.quote_id, a.technician_id,
            a.estimated_hours, a.notes, a.status,
            v.body_type, qo.name AS quote_option_title
     FROM appointments a
     JOIN vehicles v ON v.id = a.vehicle_id AND v.organization_id = a.organization_id
     LEFT JOIN quotes q ON q.id = a.quote_id AND q.organization_id = a.organization_id
     LEFT JOIN quote_options qo ON qo.id = q.selected_option_id
     WHERE a.id = $1 AND a.organization_id = $2
     FOR UPDATE OF a`,
    [ref.id, organizationId]
  );
  if (appts.length === 0) throw new Error("Marcação da Agenda não encontrada.");
  const appt = appts[0];
  if (appt.status === "cancelled" || appt.status === "no_show") {
    throw new Error("Esta marcação está cancelada.");
  }
  if (panelCode !== undefined && !isPanelCodeForBodyType(String(appt.body_type), panelCode)) {
    throw new Error("Peça inválida para este tipo de viatura.");
  }

  const { rows: existingWos } = await client.query<Row>(
    `SELECT id FROM work_orders
     WHERE organization_id = $1 AND vehicle_id = $2 AND status = ANY($3::text[])
     ORDER BY updated_at DESC NULLS LAST, created_at DESC
     LIMIT 1
     FOR UPDATE`,
    [organizationId, String(appt.vehicle_id), ACTIVE_WO_STATUSES]
  );
  if (existingWos.length > 0) {
    return String(existingWos[0].id);
  }

  const woNumber = `WO-TB-${Date.now().toString().slice(-6)}`;
  const serviceTitle = extractServiceTitle(appt.notes, appt.quote_option_title);
  const estimatedHours = Math.max(0, Number(appt.estimated_hours ?? 0));
  const initialStatus = appt.status === "completed" ? "completed" : "in_progress";
  const completedAt = initialStatus === "completed" ? new Date().toISOString() : null;
  const { rows: created } = await client.query<Row>(
    `INSERT INTO work_orders
       (organization_id, work_order_number, vehicle_id, customer_id, quote_id,
        primary_technician_id, status, service_title, progress_percentage, estimated_hours, actual_hours_spent, completed_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 0, $9, 0, $10)
     RETURNING id`,
    [
      organizationId,
      woNumber,
      appt.vehicle_id,
      appt.customer_id,
      appt.quote_id ?? null,
      appt.technician_id ?? null,
      initialStatus,
      serviceTitle,
      estimatedHours,
      completedAt,
    ]
  );
  return String(created[0].id);
}

async function assertPanelNotCompleted(
  client: PoolClient,
  organizationId: string,
  workOrderId: string,
  panelCode: string
): Promise<void> {
  const { rows } = await client.query<Row>(
    `SELECT status FROM work_order_panels
     WHERE work_order_id = $1 AND panel_code = $2 AND organization_id = $3`,
    [workOrderId, panelCode, organizationId]
  );
  if (rows[0]?.status === "completed") {
    throw new Error("Peça já concluída. Reabre-a para registar mais tempo.");
  }
}

async function ensurePanelRow(
  client: PoolClient,
  organizationId: string,
  workOrderId: string,
  panelCode: string
): Promise<void> {
  await client.query(
    `INSERT INTO work_order_panels (organization_id, work_order_id, panel_code)
     VALUES ($1, $2, $3)
     ON CONFLICT (work_order_id, panel_code) DO NOTHING`,
    [organizationId, workOrderId, panelCode]
  );
}

/**
 * Para qualquer cronómetro aberto do mesmo técnico noutra peça ou viatura
 * antes de iniciar um novo (evita cronómetros esquecidos em paralelo).
 */
async function stopOtherRunningTimersForTechnician(
  client: PoolClient,
  organizationId: string,
  technicianName: string
): Promise<void> {
  const { rows } = await client.query<Row>(
    `SELECT id, EXTRACT(EPOCH FROM (NOW() - started_at)) AS seconds
     FROM work_order_panel_time_entries
     WHERE organization_id = $1 AND technician_name = $2
       AND source = 'timer' AND ended_at IS NULL AND minutes IS NULL
     FOR UPDATE`,
    [organizationId, technicianName]
  );

  for (const row of rows) {
    const id = String(row.id);
    const seconds = Number(row.seconds ?? 0);
    if (seconds < 30) {
      await client.query(
        `DELETE FROM work_order_panel_time_entries WHERE id = $1 AND organization_id = $2`,
        [id, organizationId]
      );
    } else {
      await client.query(
        `UPDATE work_order_panel_time_entries
         SET ended_at = NOW(),
             minutes = LEAST(ROUND((EXTRACT(EPOCH FROM (NOW() - started_at)) / 60)::numeric, 2), 1440),
             updated_at = NOW()
         WHERE id = $1 AND organization_id = $2`,
        [id, organizationId]
      );
    }
  }
}

export async function startPanelTimer(
  organizationId: string,
  jobId: string,
  panelCode: string,
  phaseKey: string,
  technicianName: string
): Promise<{ ok: boolean; workOrderId?: string; error?: string }> {
  try {
    assertPhaseKey(phaseKey);
    const technician = cleanName(technicianName);
    const workOrderId = await withTransaction(async (client) => {
      const resolvedId = await resolveOrCreateWorkOrder(client, organizationId, jobId, panelCode);
      await assertPanelNotCompleted(client, organizationId, resolvedId, panelCode);
      await stopOtherRunningTimersForTechnician(client, organizationId, technician);
      await ensurePanelRow(client, organizationId, resolvedId, panelCode);
      await client.query(
        `INSERT INTO work_order_panel_time_entries
           (organization_id, work_order_id, panel_code, phase_key, source, started_at, technician_name)
         VALUES ($1, $2, $3, $4, 'timer', NOW(), $5)`,
        [organizationId, resolvedId, panelCode, phaseKey, technician]
      );
      return resolvedId;
    });
    return { ok: true, workOrderId };
  } catch (e) {
    return { ok: false, error: errorMessage(e, "Erro ao iniciar o cronómetro.") };
  }
}

export async function getActiveRunningPanelTimer(
  organizationId: string,
  technicianName?: string
): Promise<RunningPanelTimerInfo | null> {
  assertUuid(organizationId, "Organização");
  const cleanTech = technicianName?.trim().slice(0, 100) || null;
  const { rows } = await getDb().query<Row>(
    `SELECT te.id AS entry_id, te.work_order_id, te.panel_code, te.phase_key,
            te.started_at, v.make, v.model, v.plate_display, NOW() AS server_now
     FROM work_order_panel_time_entries te
     JOIN work_orders w ON w.id = te.work_order_id AND w.organization_id = te.organization_id
     JOIN vehicles v ON v.id = w.vehicle_id AND v.organization_id = w.organization_id
     WHERE te.organization_id = $1
       AND v.status = 'active'
       AND te.source = 'timer'
       AND te.ended_at IS NULL
       AND te.minutes IS NULL
     ORDER BY
       CASE WHEN $2::text IS NOT NULL AND te.technician_name = $2 THEN 0 ELSE 1 END,
       te.started_at DESC
     LIMIT 1`,
    [organizationId, cleanTech]
  );

  if (rows.length === 0) return null;
  const r = rows[0];
  const plate = r.plate_display ? ` (${String(r.plate_display)})` : "";
  const code = String(r.panel_code);
  return {
    entryId: String(r.entry_id),
    workOrderId: String(r.work_order_id),
    vehicleLabel: `${String(r.make)} ${String(r.model)}${plate}`,
    panelCode: code,
    panelLabel: panelLabel(code),
    phaseKey: String(r.phase_key) as PanelPhaseKey,
    startedAt: iso(r.started_at) ?? new Date().toISOString(),
    serverNow: iso(r.server_now) ?? new Date().toISOString(),
  };
}

async function stopRunningTimer(
  client: PoolClient,
  organizationId: string,
  workOrderId: string,
  where: { entryId: string } | { panelCode: string }
): Promise<{ stopped: boolean; discarded: boolean }> {
  const byEntry = "entryId" in where;
  const { rows } = await client.query<Row>(
    `SELECT id, EXTRACT(EPOCH FROM (NOW() - started_at)) AS seconds
     FROM work_order_panel_time_entries
     WHERE work_order_id = $1 AND organization_id = $2
       AND source = 'timer' AND ended_at IS NULL AND minutes IS NULL
       AND ${byEntry ? "id = $3" : "panel_code = $3"}
     FOR UPDATE`,
    [workOrderId, organizationId, byEntry ? where.entryId : where.panelCode]
  );
  if (rows.length === 0) return { stopped: false, discarded: false };

  const id = String(rows[0].id);
  const seconds = Number(rows[0].seconds ?? 0);
  if (seconds < 30) {
    await client.query(
      `DELETE FROM work_order_panel_time_entries WHERE id = $1 AND organization_id = $2`,
      [id, organizationId]
    );
    return { stopped: true, discarded: true };
  }
  await client.query(
    `UPDATE work_order_panel_time_entries
     SET ended_at = NOW(),
         minutes = LEAST(ROUND((EXTRACT(EPOCH FROM (NOW() - started_at)) / 60)::numeric, 2), 1440),
         updated_at = NOW()
     WHERE id = $1 AND organization_id = $2`,
    [id, organizationId]
  );
  return { stopped: true, discarded: false };
}

export async function stopPanelTimer(
  organizationId: string,
  jobId: string,
  entryId: string
): Promise<{ ok: boolean; workOrderId?: string; discarded?: boolean; error?: string }> {
  try {
    assertUuid(entryId, "Registo");
    const result = await withTransaction(async (client) => {
      const resolvedId = await resolveOrCreateWorkOrder(client, organizationId, jobId);
      const stopped = await stopRunningTimer(client, organizationId, resolvedId, { entryId });
      if (!stopped.stopped) throw new Error("Este cronómetro já não está a correr.");
      return { resolvedId, discarded: stopped.discarded };
    });
    return { ok: true, workOrderId: result.resolvedId, discarded: result.discarded };
  } catch (e) {
    return { ok: false, error: errorMessage(e, "Erro ao parar o cronómetro.") };
  }
}

export async function addManualPanelTime(
  organizationId: string,
  jobId: string,
  panelCode: string,
  phaseKey: string,
  minutes: number,
  technicianName: string,
  notes?: string
): Promise<{ ok: boolean; workOrderId?: string; error?: string }> {
  try {
    assertPhaseKey(phaseKey);
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 1440) {
      throw new Error("O tempo tem de estar entre 1 minuto e 24 horas.");
    }
    const technician = cleanName(technicianName);
    const note = notes?.trim().slice(0, 500) || null;
    const workOrderId = await withTransaction(async (client) => {
      const resolvedId = await resolveOrCreateWorkOrder(client, organizationId, jobId, panelCode);
      await assertPanelNotCompleted(client, organizationId, resolvedId, panelCode);
      await ensurePanelRow(client, organizationId, resolvedId, panelCode);
      await client.query(
        `INSERT INTO work_order_panel_time_entries
           (organization_id, work_order_id, panel_code, phase_key, source, minutes, technician_name, notes)
         VALUES ($1, $2, $3, $4, 'manual', $5, $6, $7)`,
        [
          organizationId,
          resolvedId,
          panelCode,
          phaseKey,
          Math.round(minutes * 100) / 100,
          technician,
          note,
        ]
      );
      return resolvedId;
    });
    return { ok: true, workOrderId };
  } catch (e) {
    return { ok: false, error: errorMessage(e, "Erro ao lançar o tempo.") };
  }
}

export async function deletePanelTimeEntry(
  organizationId: string,
  jobId: string,
  entryId: string
): Promise<{ ok: boolean; workOrderId?: string; error?: string }> {
  try {
    assertUuid(entryId, "Registo");
    const workOrderId = await withTransaction(async (client) => {
      const resolvedId = await resolveOrCreateWorkOrder(client, organizationId, jobId);
      const { rows } = await client.query<Row>(
        `SELECT panel_code FROM work_order_panel_time_entries
         WHERE id = $1 AND work_order_id = $2 AND organization_id = $3`,
        [entryId, resolvedId, organizationId]
      );
      if (rows.length === 0) throw new Error("Registo não encontrado.");
      await assertPanelNotCompleted(client, organizationId, resolvedId, String(rows[0].panel_code));
      await client.query(
        `DELETE FROM work_order_panel_time_entries WHERE id = $1 AND organization_id = $2`,
        [entryId, organizationId]
      );
      return resolvedId;
    });
    return { ok: true, workOrderId };
  } catch (e) {
    return { ok: false, error: errorMessage(e, "Erro ao apagar o registo.") };
  }
}

export async function setPanelCompleted(
  organizationId: string,
  jobId: string,
  panelCode: string,
  completed: boolean,
  completedByName: string
): Promise<{ ok: boolean; workOrderId?: string; error?: string }> {
  try {
    const author = cleanName(completedByName);
    const workOrderId = await withTransaction(async (client) => {
      const resolvedId = await resolveOrCreateWorkOrder(client, organizationId, jobId, panelCode);
      if (completed) {
        await stopRunningTimer(client, organizationId, resolvedId, { panelCode });
        const { rows } = await client.query<Row>(
          `SELECT COALESCE(SUM(minutes), 0) AS total
           FROM work_order_panel_time_entries
           WHERE work_order_id = $1 AND panel_code = $2 AND organization_id = $3
             AND minutes IS NOT NULL`,
          [resolvedId, panelCode, organizationId]
        );
        if (!(Number(rows[0]?.total ?? 0) > 0)) {
          throw new Error("Regista tempo nesta peça antes de a marcar como concluída.");
        }
        await client.query(
          `INSERT INTO work_order_panels
             (organization_id, work_order_id, panel_code, status, completed_at, completed_by_name)
           VALUES ($1, $2, $3, 'completed', NOW(), $4)
           ON CONFLICT (work_order_id, panel_code) DO UPDATE
             SET status = 'completed', completed_at = NOW(),
                 completed_by_name = EXCLUDED.completed_by_name, updated_at = NOW()`,
          [organizationId, resolvedId, panelCode, author]
        );
      } else {
        await client.query(
          `UPDATE work_order_panels
           SET status = 'in_progress', completed_at = NULL, completed_by_name = NULL, updated_at = NOW()
           WHERE work_order_id = $1 AND panel_code = $2 AND organization_id = $3`,
          [resolvedId, panelCode, organizationId]
        );
      }
      return resolvedId;
    });
    return { ok: true, workOrderId };
  } catch (e) {
    return { ok: false, error: errorMessage(e, "Erro ao atualizar a peça.") };
  }
}
