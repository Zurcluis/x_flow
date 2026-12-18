import { getDb } from "@/lib/db";
import { generateQcCertificateNumber } from "@/lib/tokens";
import { WorkOrder } from "@/domains/checkins/types";
import {
  MaterialUsage,
  PhaseKey,
  QCCategory,
  QCInspection,
  QCItem,
  QCItemStatus,
  WorkOrderChecklistItem,
  WorkOrderPhase,
  WorkOrderTimeEntry,
} from "@/domains/production/types";
import { initialBMWQCInspection } from "@/lib/demo-data/production-phases-data";
import {
  addCivilDays,
  civilDateFromKey,
  civilDateKey,
  todayWorkshopDateKey,
  workshopDateKey,
  workshopIsoFromWallTime,
  workshopTime,
} from "@/domains/calendar/datetime";
import { appointmentAppearsOnDay } from "@/domains/calendar/holidays-pt";

type Row = Record<string, unknown>;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertUuid(value: string, label: string): void {
  if (!UUID_PATTERN.test(value)) throw new Error(`${label} inválido.`);
}

const PHASE_KEYS: readonly PhaseKey[] = [
  "prep_decontamination",
  "disassembly",
  "film_cutting",
  "application",
  "assembly",
  "thermal_cure",
  "detailing_finish",
  "quality_control",
  "subcontracted",
];

function assertPhaseKey(value: string): asserts value is PhaseKey {
  if (!PHASE_KEYS.includes(value as PhaseKey)) throw new Error("Fase inválida.");
}

function assertHours(hours: number): void {
  if (!Number.isFinite(hours) || hours < 0.25 || hours > 24) {
    throw new Error("As horas têm de estar entre 0,25 e 24.");
  }
}

function iso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function num(value: unknown): number {
  return value === null || value === undefined ? 0 : Number(value);
}

type PgExecutor = {
  query: (sql: string, values?: unknown[]) => Promise<{ rows: Row[] }>;
  release?: () => void;
};

export interface ProductionCalendarItem {
  id: string;
  dateKey: string;
  startTime: string;
  endTime: string;
  estimatedHours: number;
  status: string;
  serviceTitle: string;
  vehicleId: string;
  vehicleModel: string;
  vehiclePlate: string;
  customerId: string;
  customerName: string;
  bayName: string;
  hasActiveWorkOrder: boolean;
}

const APPT_STATUS_LABEL: Record<string, string> = {
  scheduled: "Agendada",
  confirmed: "Confirmada",
  in_progress: "Em curso",
  completed: "Concluída",
};

export async function listProductionCalendarLinks(
  organizationId: string
): Promise<ProductionCalendarItem[]> {
  assertUuid(organizationId, "Organização");
  const todayKey = todayWorkshopDateKey();
  const startIso = workshopIsoFromWallTime(todayKey, "00:00") ?? `${todayKey}T00:00:00Z`;
  const horizonKey = civilDateKey(addCivilDays(civilDateFromKey(todayKey), 14));
  const endIso = workshopIsoFromWallTime(horizonKey, "00:00") ?? `${horizonKey}T00:00:00Z`;

  const { rows } = await getDb().query<Row>(
    `SELECT a.id, a.start_time, a.end_time, a.estimated_hours, a.status, a.notes,
            a.vehicle_id, a.customer_id,
            v.make || ' ' || v.model AS vehicle_model, v.plate_display AS plate,
            c.name AS customer_name, b.name AS bay_name,
            EXISTS (
              SELECT 1 FROM work_orders w
              WHERE w.organization_id = a.organization_id
                AND a.vehicle_id IS NOT NULL
                AND w.vehicle_id = a.vehicle_id
                AND w.status <> 'completed'
            ) AS has_active_wo
     FROM appointments a
     LEFT JOIN vehicles v ON v.id = a.vehicle_id AND v.organization_id = a.organization_id
     LEFT JOIN customers c ON c.id = a.customer_id AND c.organization_id = a.organization_id
     LEFT JOIN bays b ON b.id = a.bay_id AND b.organization_id = a.organization_id
     WHERE a.organization_id = $1
       AND a.status <> 'cancelled'
       AND a.end_time >= $2
       AND a.start_time < $3
     ORDER BY a.start_time ASC
     LIMIT 24`,
    [organizationId, startIso, endIso]
  );

  return rows
    .filter((r) => {
      const sIso = new Date(r.start_time as string).toISOString();
      const eIso = new Date(r.end_time as string).toISOString();
      const dKey = workshopDateKey(new Date(sIso));
      const checkKey = dKey < todayKey ? todayKey : dKey;
      return appointmentAppearsOnDay(sIso, eIso, dKey, checkKey);
    })
    .map((r) => {
      const sDate = new Date(r.start_time as string);
      const eDate = new Date(r.end_time as string);
      const rawKey = workshopDateKey(sDate);
      return {
        id: String(r.id),
        dateKey: rawKey < todayKey ? todayKey : rawKey,
        startTime: workshopTime(sDate),
        endTime: workshopTime(eDate),
        estimatedHours: num(r.estimated_hours),
        status: APPT_STATUS_LABEL[String(r.status)] ?? String(r.status),
        serviceTitle: r.notes ? String(r.notes) : "Serviço agendado",
        vehicleId: r.vehicle_id ? String(r.vehicle_id) : "",
        vehicleModel: r.vehicle_model ? String(r.vehicle_model) : "",
        vehiclePlate: r.plate ? String(r.plate) : "",
        customerId: r.customer_id ? String(r.customer_id) : "",
        customerName: r.customer_name ? String(r.customer_name) : "",
        bayName: r.bay_name ? String(r.bay_name) : "Externo",
        hasActiveWorkOrder: Boolean(r.has_active_wo),
      };
    });
}

export async function listWorkOrders(organizationId: string): Promise<WorkOrder[]> {
  const { rows } = await getDb().query<Row>(
    `SELECT w.*, v.plate_display, v.make || ' ' || v.model AS vehicle_model,
            c.name AS customer_name, p.name AS technician_name,
            qo.total_with_vat AS quote_total_with_vat,
            qo.taxable_base AS quote_taxable_base,
            qo.estimated_margin_amount AS quote_estimated_margin,
            CASE WHEN q.deposit_status = 'paid' THEN COALESCE(q.deposit_amount, 0) ELSE 0 END AS quote_deposit_paid
     FROM work_orders w
     JOIN vehicles v ON v.id = w.vehicle_id
     JOIN customers c ON c.id = w.customer_id
     LEFT JOIN profiles p ON p.id = w.primary_technician_id
     LEFT JOIN quotes q ON q.id = w.quote_id AND q.organization_id = w.organization_id
     LEFT JOIN quote_options qo ON qo.id = q.selected_option_id
     WHERE w.organization_id = $1
     ORDER BY
       CASE w.status WHEN 'in_progress' THEN 0 WHEN 'waiting_parts' THEN 1
            WHEN 'quality_control' THEN 2 WHEN 'draft' THEN 3 ELSE 4 END,
       w.started_at DESC NULLS LAST`,
    [organizationId]
  );
  return rows.map(mapWorkOrder);
}

function mapWorkOrder(r: Row): WorkOrder {
  const totalWithVat =
    r.quote_total_with_vat !== null && r.quote_total_with_vat !== undefined
      ? num(r.quote_total_with_vat)
      : undefined;
  const taxableBase =
    r.quote_taxable_base !== null && r.quote_taxable_base !== undefined
      ? num(r.quote_taxable_base)
      : undefined;
  const marginAmount =
    r.quote_estimated_margin !== null && r.quote_estimated_margin !== undefined
      ? num(r.quote_estimated_margin)
      : undefined;
  const depositPaid =
    r.quote_deposit_paid !== null && r.quote_deposit_paid !== undefined
      ? num(r.quote_deposit_paid)
      : undefined;

  return {
    id: String(r.id),
    organizationId: String(r.organization_id),
    workOrderNumber: String(r.work_order_number),
    vehicleId: String(r.vehicle_id),
    vehiclePlate: String(r.plate_display ?? ""),
    vehicleModel: String(r.vehicle_model ?? ""),
    customerId: String(r.customer_id),
    customerName: String(r.customer_name ?? ""),
    checkinId: r.checkin_id ? String(r.checkin_id) : "",
    status: r.status as WorkOrder["status"],
    serviceTitle: String(r.service_title),
    primaryTechnicianName: (r.technician_name as string) ?? "Sem técnico",
    progressPercentage: num(r.progress_percentage),
    estimatedHours: num(r.estimated_hours),
    actualHoursSpent: num(r.actual_hours_spent),
    startedAt: r.started_at ? iso(r.started_at) : "",
    completedAt: r.completed_at ? iso(r.completed_at) : undefined,
    estimatedTotalWithVat: totalWithVat,
    estimatedTaxableBase: taxableBase,
    estimatedMarginAmount: marginAmount,
    depositPaidAmount: depositPaid,
  };
}

export async function getWorkOrderDetail(
  organizationId: string,
  workOrderId: string
): Promise<{
  workOrder: WorkOrder;
  phases: WorkOrderPhase[];
  timeEntries: WorkOrderTimeEntry[];
  materialUsage: MaterialUsage[];
} | null> {
  if (!UUID_PATTERN.test(workOrderId)) return null;
  const db = getDb();
  const { rows } = await db.query<Row>(
    `SELECT w.*, v.plate_display, v.make || ' ' || v.model AS vehicle_model,
            c.name AS customer_name, p.name AS technician_name
     FROM work_orders w
     JOIN vehicles v ON v.id = w.vehicle_id
     JOIN customers c ON c.id = w.customer_id
     LEFT JOIN profiles p ON p.id = w.primary_technician_id
     WHERE w.organization_id = $1 AND w.id = $2`,
    [organizationId, workOrderId]
  );
  if (rows.length === 0) return null;
  const workOrder = mapWorkOrder(rows[0]);

  const [
    { rows: phaseRows },
    { rows: checklistRows },
    { rows: entryRows },
    { rows: usageRows },
  ] = await Promise.all([
    db.query<Row>(
      `SELECT * FROM work_order_phases WHERE work_order_id = $1 ORDER BY order_index`,
      [workOrderId]
    ),
    db.query<Row>(
      `SELECT ci.* FROM work_order_checklist_items ci
       JOIN work_order_phases ph ON ph.id = ci.phase_id
       WHERE ph.work_order_id = $1 ORDER BY ci.id`,
      [workOrderId]
    ),
    db.query<Row>(
      `SELECT * FROM work_order_time_entries WHERE work_order_id = $1 ORDER BY created_at DESC`,
      [workOrderId]
    ),
    db.query<Row>(
      `SELECT mu.*, m.roll_width_meters, m.cost_per_meter
       FROM work_order_material_usages mu
       LEFT JOIN materials m ON m.id = mu.material_id
       WHERE mu.work_order_id = $1 ORDER BY mu.created_at DESC`,
      [workOrderId]
    ),
  ]);

  const phases: WorkOrderPhase[] = phaseRows.map((r) => {
    const phaseKey = r.phase_key as PhaseKey;
    const checklist: WorkOrderChecklistItem[] = checklistRows
      .filter((c) => String(c.phase_id) === String(r.id))
      .map((c) => ({
        id: String(c.id),
        phaseKey,
        label: String(c.label),
        isCompleted: Boolean(c.is_completed),
        completedByName: (c.completed_by_name as string) ?? undefined,
        completedAt: c.completed_at ? iso(c.completed_at) : undefined,
      }));
    return {
      id: String(r.id),
      workOrderId,
      phaseKey,
      name: String(r.name),
      status: r.status as WorkOrderPhase["status"],
      orderIndex: num(r.order_index),
      startedAt: r.started_at ? iso(r.started_at) : undefined,
      completedAt: r.completed_at ? iso(r.completed_at) : undefined,
      estimatedHours: num(r.estimated_hours),
      actualHours: num(r.actual_hours),
      checklist,
    };
  });

  const timeEntries: WorkOrderTimeEntry[] = entryRows.map((r) => ({
    id: String(r.id),
    workOrderId,
    phaseKey: r.phase_key as PhaseKey,
    technicianName: String(r.technician_name),
    hoursSpent: num(r.hours_spent),
    notes: (r.notes as string) ?? undefined,
    createdAt: iso(r.created_at),
  }));

  const materialUsage: MaterialUsage[] = usageRows.map((r) => ({
    id: String(r.id),
    workOrderId,
    materialId: r.material_id ? String(r.material_id) : "",
    materialName: String(r.material_name),
    batchNumber: String(r.batch_number),
    estimatedMeters: num(r.estimated_meters),
    actualMeters: num(r.actual_meters),
    scrapPercentage: num(r.scrap_percentage),
    rollWidthMeters: num(r.roll_width_meters ?? 1.52),
    costPerMeter: num(r.cost_per_meter),
  }));

  return { workOrder, phases, timeEntries, materialUsage };
}

async function recalcProgress(
  client: PgExecutor,
  organizationId: string,
  workOrderId: string
) {
  const { rows } = await client.query(
    `SELECT count(*)::text AS total,
            count(*) FILTER (WHERE ph.status = 'completed')::text AS done,
            (SELECT SUM(hours_spent) FROM work_order_time_entries WHERE work_order_id = $1) AS hours
     FROM work_order_phases ph
     JOIN work_orders w ON w.id = ph.work_order_id
     WHERE ph.work_order_id = $1 AND w.organization_id = $2`,
    [workOrderId, organizationId]
  );
  const total = Number(rows[0].total);
  const done = Number(rows[0].done);
  const progress = total > 0 ? Math.round((done / total) * 100) : 0;
  await client.query(
    `UPDATE work_orders SET progress_percentage = $2,
       actual_hours_spent = $3,
       status = CASE
         WHEN status = 'completed' THEN 'completed'
         WHEN $4 THEN 'quality_control'
         WHEN status = 'draft' THEN 'in_progress'
         ELSE status END,
       updated_at = NOW()
     WHERE id = $1 AND organization_id = $5`,
    [workOrderId, progress, num(rows[0].hours), done === total && total > 0, organizationId]
  );
  return { progress, allDone: done === total && total > 0 };
}

const VALID_STATUSES = ["draft", "in_progress", "waiting_parts", "quality_control", "completed"];

export async function updateWorkOrderStatus(
  organizationId: string,
  workOrderId: string,
  status: WorkOrder["status"]
): Promise<{ ok: boolean; error?: string }> {
  if (!VALID_STATUSES.includes(status)) {
    return { ok: false, error: "Estado inválido." };
  }
  try {
    assertUuid(organizationId, "Organização");
    assertUuid(workOrderId, "Ordem de trabalho");
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Dados inválidos." };
  }

  const db = getDb();
  const client = (await db.connect()) as PgExecutor & { release: () => void };
  try {
    await client.query("BEGIN");

    if (status === "completed") {
      const { rows } = await client.query(
        `SELECT count(*)::text AS total,
                count(*) FILTER (WHERE ph.status = 'completed')::text AS done
         FROM work_order_phases ph
         JOIN work_orders w ON w.id = ph.work_order_id
         WHERE ph.work_order_id = $1 AND w.organization_id = $2`,
        [workOrderId, organizationId]
      );
      const total = Number(rows[0].total);
      const done = Number(rows[0].done);
      if (total === 0 || done < total) {
        throw new Error("Conclui todas as fases antes de fechar a ordem de trabalho.");
      }
    }

    const { rows: updated } = await client.query(
      `UPDATE work_orders
       SET status = $3,
           completed_at = CASE WHEN $3 = 'completed' THEN NOW() ELSE NULL END,
           updated_at = NOW()
       WHERE id = $1 AND organization_id = $2 RETURNING id`,
      [workOrderId, organizationId, status]
    );
    if (updated.length === 0) throw new Error("Ordem de trabalho não encontrada.");

    await recalcProgress(client, organizationId, workOrderId);
    // reafirmar o estado escolhido (recalcProgress pode mudar draft/QC)
    await client.query(
      `UPDATE work_orders SET status = $3, updated_at = NOW()
       WHERE id = $1 AND organization_id = $2`,
      [workOrderId, organizationId, status]
    );
    await client.query("COMMIT");
    return { ok: true };
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    return { ok: false, error: e instanceof Error ? e.message : "Erro ao mudar estado." };
  } finally {
    client.release();
  }
}

export async function completePhase(
  organizationId: string,
  workOrderId: string,
  phaseId: string
): Promise<{ ok: boolean; error?: string }> {
  const db = getDb();
  const client = (await db.connect()) as PgExecutor & { release: () => void };
  try {
    assertUuid(organizationId, "Organização");
    assertUuid(workOrderId, "Ordem de trabalho");
    assertUuid(phaseId, "Fase");

    await client.query("BEGIN");
    const { rows: locked } = await client.query(
      `SELECT id FROM work_orders WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [workOrderId, organizationId]
    );
    if (locked.length === 0) throw new Error("Ordem de trabalho não encontrada.");

    const { rows: pendingItems } = await client.query(
      `SELECT count(*)::int AS n
       FROM work_order_checklist_items ci
       JOIN work_order_phases ph ON ph.id = ci.phase_id
       WHERE ph.id = $1 AND ph.work_order_id = $2 AND ci.is_completed = false`,
      [phaseId, workOrderId]
    );
    if (Number(pendingItems[0].n) > 0) {
      throw new Error("Conclui todos os itens do checklist antes de fechar a fase.");
    }

    const { rows } = await client.query(
      `UPDATE work_order_phases ph
       SET status = 'completed', completed_at = NOW(),
           started_at = COALESCE(ph.started_at, NOW()),
           actual_hours = CASE WHEN ph.actual_hours > 0 THEN ph.actual_hours ELSE ph.estimated_hours END
       FROM work_orders w
       WHERE ph.id = $1 AND ph.work_order_id = $2 AND w.id = ph.work_order_id
         AND w.organization_id = $3 AND ph.status <> 'completed'
       RETURNING ph.phase_key`,
      [phaseId, workOrderId, organizationId]
    );

    if (rows.length === 0) {
      const { rows: existing } = await client.query(
        `SELECT 1 FROM work_order_phases ph
         JOIN work_orders w ON w.id = ph.work_order_id
         WHERE ph.id = $1 AND ph.work_order_id = $2 AND w.organization_id = $3
           AND ph.status = 'completed'`,
        [phaseId, workOrderId, organizationId]
      );
      if (existing.length === 0) throw new Error("Fase não encontrada.");
    } else {
      const phaseKey = String(rows[0].phase_key);
      await client.query(
        `INSERT INTO work_order_time_entries (work_order_id, phase_key, technician_name, hours_spent, notes)
         SELECT $1, $2, COALESCE(p.name, 'Equipa'), ph.estimated_hours, 'Conclusão de fase'
         FROM work_order_phases ph
         JOIN work_orders w ON w.id = ph.work_order_id
         LEFT JOIN profiles p ON p.id = w.primary_technician_id
         WHERE ph.id = $3 AND ph.work_order_id = $1 AND w.organization_id = $4
           AND NOT EXISTS (
             SELECT 1 FROM work_order_time_entries te
             WHERE te.work_order_id = $1 AND te.phase_key = $2
           )`,
        [workOrderId, phaseKey, phaseId, organizationId]
      );
    }

    await recalcProgress(client, organizationId, workOrderId);
    await client.query("COMMIT");
    return { ok: true };
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    return { ok: false, error: e instanceof Error ? e.message : "Erro ao concluir fase." };
  } finally {
    client.release();
  }
}

export async function startPhase(
  organizationId: string,
  workOrderId: string,
  phaseId: string
): Promise<{ ok: boolean; error?: string }> {
  const db = getDb();
  const client = (await db.connect()) as PgExecutor & { release: () => void };
  try {
    assertUuid(organizationId, "Organização");
    assertUuid(workOrderId, "Ordem de trabalho");
    assertUuid(phaseId, "Fase");

    await client.query("BEGIN");
    const { rows } = await client.query(
      `UPDATE work_order_phases ph
       SET status = 'in_progress', started_at = COALESCE(ph.started_at, NOW())
       FROM work_orders w
       WHERE ph.id = $1 AND ph.work_order_id = $2 AND w.id = ph.work_order_id
         AND w.organization_id = $3 AND ph.status <> 'completed'
       RETURNING ph.id`,
      [phaseId, workOrderId, organizationId]
    );
    if (rows.length === 0) {
      const { rows: existing } = await client.query(
        `SELECT ph.status FROM work_order_phases ph
         JOIN work_orders w ON w.id = ph.work_order_id
         WHERE ph.id = $1 AND ph.work_order_id = $2 AND w.organization_id = $3`,
        [phaseId, workOrderId, organizationId]
      );
      if (existing.length === 0) throw new Error("Fase não encontrada.");
      if (existing[0].status === "completed") throw new Error("A fase já está concluída.");
    }

    await client.query(
      `UPDATE work_orders
       SET status = 'in_progress', started_at = COALESCE(started_at, NOW()), updated_at = NOW()
       WHERE id = $1 AND organization_id = $2 AND status = 'draft'`,
      [workOrderId, organizationId]
    );
    await client.query("COMMIT");
    return { ok: true };
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    return { ok: false, error: e instanceof Error ? e.message : "Erro ao iniciar fase." };
  } finally {
    client.release();
  }
}

export async function toggleChecklistItem(
  organizationId: string,
  workOrderId: string,
  itemId: string,
  completed: boolean,
  completedByName: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    assertUuid(organizationId, "Organização");
    assertUuid(workOrderId, "Ordem de trabalho");
    assertUuid(itemId, "Item de checklist");
    const author = completedByName.trim().slice(0, 100);
    if (completed && !author) throw new Error("Autor do checklist inválido.");

    const { rows } = await getDb().query<Row>(
      `UPDATE work_order_checklist_items ci
       SET is_completed = $4,
           completed_by_name = $5,
           completed_at = CASE WHEN $4 THEN NOW() ELSE NULL END
       FROM work_order_phases ph
       JOIN work_orders w ON w.id = ph.work_order_id
       WHERE ci.id = $1 AND ci.phase_id = ph.id
         AND ph.work_order_id = $2 AND w.organization_id = $3
         AND ph.status <> 'completed'
       RETURNING ci.id`,
      [itemId, workOrderId, organizationId, completed, completed ? author : null]
    );
    if (rows.length === 0) {
      throw new Error("Item não encontrado ou fase já concluída.");
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro no checklist." };
  }
}

export async function addTimeEntry(
  organizationId: string,
  workOrderId: string,
  phaseKey: PhaseKey,
  technicianName: string,
  hoursSpent: number,
  notes?: string
): Promise<{ ok: boolean; error?: string }> {
  const db = getDb();
  const client = (await db.connect()) as PgExecutor & { release: () => void };
  try {
    assertUuid(organizationId, "Organização");
    assertUuid(workOrderId, "Ordem de trabalho");
    assertPhaseKey(phaseKey);
    assertHours(hoursSpent);
    const technician = technicianName.trim().slice(0, 100);
    if (!technician) throw new Error("Técnico inválido.");
    const note = notes?.trim().slice(0, 500) || null;

    await client.query("BEGIN");
    const { rows: orders } = await client.query(
      `SELECT 1 FROM work_orders WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [workOrderId, organizationId]
    );
    if (orders.length === 0) throw new Error("Ordem de trabalho não encontrada.");

    const { rows: phases } = await client.query(
      `SELECT 1 FROM work_order_phases WHERE work_order_id = $1 AND phase_key = $2`,
      [workOrderId, phaseKey]
    );
    if (phases.length === 0) throw new Error("Fase inválida para esta ordem de trabalho.");

    await client.query(
      `INSERT INTO work_order_time_entries (work_order_id, phase_key, technician_name, hours_spent, notes)
       VALUES ($1,$2,$3,$4,$5)`,
      [workOrderId, phaseKey, technician, hoursSpent, note]
    );
    await recalcProgress(client, organizationId, workOrderId);
    await client.query("COMMIT");
    return { ok: true };
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    return { ok: false, error: e instanceof Error ? e.message : "Erro ao registar horas." };
  } finally {
    client.release();
  }
}

const VALID_QC_CATEGORIES: readonly QCCategory[] = [
  "finish",
  "edges",
  "alignment",
  "cleanliness",
  "safety",
];

const VALID_QC_ITEM_STATUSES: readonly QCItemStatus[] = ["pass", "fail", "na"];

function normalizeQcCategory(value: unknown): QCCategory {
  const str = String(value ?? "finish") as QCCategory;
  return VALID_QC_CATEGORIES.includes(str) ? str : "finish";
}

function normalizeQcItemStatus(value: unknown): QCItemStatus {
  const str = String(value ?? "pass") as QCItemStatus;
  return VALID_QC_ITEM_STATUSES.includes(str) ? str : "pass";
}

function mapQcItem(r: Row): QCItem {
  return {
    id: String(r.id),
    criterionName: String(r.criterion_name),
    category: normalizeQcCategory(r.category),
    status: normalizeQcItemStatus(r.status),
    reworkNotes: (r.rework_notes as string) ?? undefined,
    resolvedAt: r.resolved_at ? iso(r.resolved_at) : undefined,
    photoUrl: (r.photo_url as string) ?? undefined,
  };
}

function mapQcInspection(
  r: Row,
  woRow: Row,
  itemRows: Row[]
): QCInspection {
  const rawStatus = String(r.status ?? "in_rework");
  const status: QCInspection["status"] =
    rawStatus === "passed" || rawStatus === "failed" || rawStatus === "in_rework"
      ? rawStatus
      : "in_rework";

  return {
    id: String(r.id),
    workOrderId: String(r.work_order_id),
    vehiclePlate: String(woRow.plate_display ?? ""),
    vehicleModel: String(woRow.vehicle_model ?? ""),
    customerName: String(woRow.customer_name ?? ""),
    inspectorName: String(r.inspector_name ?? "Inspetor QC"),
    status,
    items: itemRows.map(mapQcItem),
    overallNotes: (r.overall_notes as string) ?? undefined,
    certificateNumber: (r.certificate_number as string) ?? undefined,
    approvedAt: r.approved_at ? iso(r.approved_at) : undefined,
    signatureDataUrl: (r.signature_data_url as string) ?? undefined,
    createdAt: r.created_at ? iso(r.created_at) : new Date().toISOString(),
  };
}

export async function getOrCreateQcInspection(
  organizationId: string,
  workOrderId: string,
  inspectorName: string
): Promise<QCInspection> {
  assertUuid(organizationId, "Organização");
  assertUuid(workOrderId, "Ordem de trabalho");
  const inspector = inspectorName.trim().slice(0, 100) || "Equipa QC";

  const db = getDb();
  const client = (await db.connect()) as PgExecutor & { release: () => void };
  try {
    await client.query("BEGIN");

    const { rows: woRows } = await client.query(
      `SELECT w.id, v.plate_display, v.make || ' ' || v.model AS vehicle_model,
              c.name AS customer_name
       FROM work_orders w
       JOIN vehicles v ON v.id = w.vehicle_id
       JOIN customers c ON c.id = w.customer_id
       WHERE w.id = $1 AND w.organization_id = $2
       FOR UPDATE OF w`,
      [workOrderId, organizationId]
    );
    if (woRows.length === 0) {
      throw new Error("Ordem de trabalho não encontrada.");
    }
    const woRow = woRows[0];

    const { rows: existingInspections } = await client.query(
      `SELECT * FROM qc_inspections
       WHERE work_order_id = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [workOrderId]
    );

    let inspectionRow: Row;
    if (existingInspections.length === 0) {
      const { rows: createdRows } = await client.query(
        `INSERT INTO qc_inspections (work_order_id, inspector_name, status, overall_notes)
         VALUES ($1, $2, 'in_rework', NULL)
         RETURNING *`,
        [workOrderId, inspector]
      );
      inspectionRow = createdRows[0];

      for (const seedItem of initialBMWQCInspection.items) {
        await client.query(
          `INSERT INTO qc_items (inspection_id, criterion_name, category, status)
           VALUES ($1, $2, $3, $4)`,
          [
            String(inspectionRow.id),
            seedItem.criterionName,
            normalizeQcCategory(seedItem.category),
            normalizeQcItemStatus(seedItem.status),
          ]
        );
      }
    } else {
      inspectionRow = existingInspections[0];
    }

    let { rows: itemRows } = await client.query(
      `SELECT * FROM qc_items
       WHERE inspection_id = $1
       ORDER BY id`,
      [String(inspectionRow.id)]
    );

    if (itemRows.length === 0) {
      for (const seedItem of initialBMWQCInspection.items) {
        await client.query(
          `INSERT INTO qc_items (inspection_id, criterion_name, category, status)
           VALUES ($1, $2, $3, $4)`,
          [
            String(inspectionRow.id),
            seedItem.criterionName,
            normalizeQcCategory(seedItem.category),
            normalizeQcItemStatus(seedItem.status),
          ]
        );
      }
      const reloaded = await client.query(
        `SELECT * FROM qc_items WHERE inspection_id = $1 ORDER BY id`,
        [String(inspectionRow.id)]
      );
      itemRows = reloaded.rows;
    }

    await client.query("COMMIT");
    return mapQcInspection(inspectionRow, woRow, itemRows);
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

export async function saveQcInspection(
  organizationId: string,
  workOrderId: string,
  input: {
    inspectorName: string;
    overallNotes?: string;
    items: Array<{
      id?: string;
      criterionName: string;
      category: string;
      status: "pass" | "fail" | "na";
      reworkNotes?: string;
    }>;
    finalizeApprove?: boolean;
  }
): Promise<QCInspection> {
  assertUuid(organizationId, "Organização");
  assertUuid(workOrderId, "Ordem de trabalho");

  const inspector = input.inspectorName.trim().slice(0, 100) || "Equipa QC";
  const overallNotes = input.overallNotes?.trim().slice(0, 2000) || null;
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new Error("A inspeção QC requer os critérios de avaliação.");
  }

  const hasFailures = input.items.some((item) => item.status === "fail");
  if (input.finalizeApprove && hasFailures) {
    throw new Error(
      "Não é possível aprovar o Controlo de Qualidade enquanto existirem critérios reprovados."
    );
  }

  const db = getDb();
  const client = (await db.connect()) as PgExecutor & { release: () => void };
  try {
    await client.query("BEGIN");

    const { rows: woRows } = await client.query(
      `SELECT w.id, v.plate_display, v.make || ' ' || v.model AS vehicle_model,
              c.name AS customer_name
       FROM work_orders w
       JOIN vehicles v ON v.id = w.vehicle_id
       JOIN customers c ON c.id = w.customer_id
       WHERE w.id = $1 AND w.organization_id = $2
       FOR UPDATE OF w`,
      [workOrderId, organizationId]
    );
    if (woRows.length === 0) {
      throw new Error("Ordem de trabalho não encontrada.");
    }
    const woRow = woRows[0];

    const { rows: existingInspections } = await client.query(
      `SELECT * FROM qc_inspections
       WHERE work_order_id = $1
       ORDER BY created_at DESC
       LIMIT 1
       FOR UPDATE`,
      [workOrderId]
    );

    let inspectionId: string;
    let existingCertNumber: string | null = null;
    if (existingInspections.length === 0) {
      const { rows: createdRows } = await client.query(
        `INSERT INTO qc_inspections (work_order_id, inspector_name, status, overall_notes)
         VALUES ($1, $2, 'in_rework', $3)
         RETURNING *`,
        [workOrderId, inspector, overallNotes]
      );
      inspectionId = String(createdRows[0].id);
    } else {
      inspectionId = String(existingInspections[0].id);
      existingCertNumber = (existingInspections[0].certificate_number as string) ?? null;
    }

    for (const item of input.items) {
      const status = normalizeQcItemStatus(item.status);
      const category = normalizeQcCategory(item.category);
      const criterionName = item.criterionName.trim().slice(0, 255);
      const reworkNotes =
        status === "fail" ? item.reworkNotes?.trim().slice(0, 1000) || null : null;

      let updatedCount = 0;
      if (item.id && UUID_PATTERN.test(item.id)) {
        const { rows: updated } = await client.query(
          `UPDATE qc_items
           SET status = $1,
               rework_notes = $2,
               resolved_at = CASE WHEN $1 = 'pass' AND status = 'fail' THEN NOW() ELSE resolved_at END
           WHERE id = $3 AND inspection_id = $4
           RETURNING id`,
          [status, reworkNotes, item.id, inspectionId]
        );
        updatedCount = updated.length;
      }

      if (updatedCount === 0) {
        const { rows: updatedByCriterion } = await client.query(
          `UPDATE qc_items
           SET status = $1,
               rework_notes = $2,
               resolved_at = CASE WHEN $1 = 'pass' AND status = 'fail' THEN NOW() ELSE resolved_at END
           WHERE inspection_id = $3 AND criterion_name = $4
           RETURNING id`,
          [status, reworkNotes, inspectionId, criterionName]
        );
        if (updatedByCriterion.length === 0) {
          await client.query(
            `INSERT INTO qc_items (inspection_id, criterion_name, category, status, rework_notes)
             VALUES ($1, $2, $3, $4, $5)`,
            [inspectionId, criterionName, category, status, reworkNotes]
          );
        }
      }
    }

    let updatedInspectionRow: Row;
    if (input.finalizeApprove) {
      const certNum =
        existingCertNumber ||
        generateQcCertificateNumber(new Date().getUTCFullYear());

      const { rows: updatedInsp } = await client.query(
        `UPDATE qc_inspections
         SET inspector_name = $2,
             overall_notes = $3,
             status = 'passed',
             approved_at = NOW(),
             certificate_number = $4
         WHERE id = $1
         RETURNING *`,
        [inspectionId, inspector, overallNotes, certNum]
      );
      updatedInspectionRow = updatedInsp[0];

      await client.query(
        `UPDATE work_order_checklist_items ci
         SET is_completed = TRUE,
             completed_by_name = COALESCE(ci.completed_by_name, $2),
             completed_at = COALESCE(ci.completed_at, NOW())
         FROM work_order_phases ph
         WHERE ci.phase_id = ph.id
           AND ph.work_order_id = $1
           AND ph.phase_key = 'quality_control'
           AND ci.is_completed = FALSE`,
        [workOrderId, inspector]
      );

      await client.query(
        `UPDATE work_order_phases
         SET status = 'completed',
             started_at = COALESCE(started_at, NOW()),
             completed_at = COALESCE(completed_at, NOW()),
             actual_hours = CASE WHEN actual_hours > 0 THEN actual_hours ELSE estimated_hours END
         WHERE work_order_id = $1 AND phase_key = 'quality_control'`,
        [workOrderId]
      );

      await client.query(
        `UPDATE work_orders
         SET status = 'completed',
             progress_percentage = 100,
             completed_at = COALESCE(completed_at, NOW()),
             updated_at = NOW()
         WHERE id = $1 AND organization_id = $2`,
        [workOrderId, organizationId]
      );
    } else {
      const nextStatus = hasFailures ? "failed" : "in_rework";
      const { rows: updatedInsp } = await client.query(
        `UPDATE qc_inspections
         SET inspector_name = $2,
             overall_notes = $3,
             status = $4
         WHERE id = $1
         RETURNING *`,
        [inspectionId, inspector, overallNotes, nextStatus]
      );
      updatedInspectionRow = updatedInsp[0];
    }

    const { rows: itemRows } = await client.query(
      `SELECT * FROM qc_items WHERE inspection_id = $1 ORDER BY id`,
      [inspectionId]
    );

    await client.query("COMMIT");
    return mapQcInspection(updatedInspectionRow, woRow, itemRows);
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
