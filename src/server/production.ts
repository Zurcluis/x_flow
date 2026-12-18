import { getDb, waitForBootstrap } from "@/lib/db";
import type { PoolClient } from "pg";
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
  WorkOrderComment,
  WorkOrderLinkedRecords,
  WorkOrderPanelSummary,
  WorkOrderPhase,
  WorkOrderTimeEntry,
} from "@/domains/production/types";
import {
  buildWorkOrderDeleteBlockMessage,
  resolveWorkOrderFinancials,
  VALID_WORK_ORDER_MATERIAL_CATEGORIES,
} from "@/domains/production/dossier";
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
     JOIN vehicles v ON v.id = w.vehicle_id AND v.organization_id = w.organization_id
     JOIN customers c ON c.id = w.customer_id AND c.organization_id = w.organization_id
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
  const agreedPrice =
    r.agreed_price_with_vat !== null && r.agreed_price_with_vat !== undefined
      ? num(r.agreed_price_with_vat)
      : undefined;
  const manualCost =
    r.estimated_cost_manual !== null && r.estimated_cost_manual !== undefined
      ? num(r.estimated_cost_manual)
      : undefined;

  const financials = resolveWorkOrderFinancials({
    agreedPriceWithVat: agreedPrice ?? null,
    estimatedCostManual: manualCost ?? null,
    quoteTotalWithVat:
      r.quote_total_with_vat !== null && r.quote_total_with_vat !== undefined
        ? num(r.quote_total_with_vat)
        : null,
    quoteTaxableBase:
      r.quote_taxable_base !== null && r.quote_taxable_base !== undefined
        ? num(r.quote_taxable_base)
        : null,
    quoteEstimatedMargin:
      r.quote_estimated_margin !== null && r.quote_estimated_margin !== undefined
        ? num(r.quote_estimated_margin)
        : null,
    depositPaidAmount:
      r.quote_deposit_paid !== null && r.quote_deposit_paid !== undefined
        ? num(r.quote_deposit_paid)
        : null,
  });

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
    quoteId: r.quote_id ? String(r.quote_id) : undefined,
    primaryTechnicianId: r.primary_technician_id
      ? String(r.primary_technician_id)
      : undefined,
    status: r.status as WorkOrder["status"],
    serviceTitle: String(r.service_title),
    primaryTechnicianName: (r.technician_name as string) ?? "Sem técnico",
    progressPercentage: num(r.progress_percentage),
    estimatedHours: num(r.estimated_hours),
    actualHoursSpent: num(r.actual_hours_spent),
    startedAt: r.started_at ? iso(r.started_at) : "",
    completedAt: r.completed_at ? iso(r.completed_at) : undefined,
    materialCategory: r.material_category
      ? (String(r.material_category) as WorkOrder["materialCategory"])
      : undefined,
    supplierName: r.supplier_name ? String(r.supplier_name) : undefined,
    workDoneSummary: r.work_done_summary ? String(r.work_done_summary) : undefined,
    internalNotes: r.internal_notes ? String(r.internal_notes) : undefined,
    agreedPriceWithVat: agreedPrice,
    estimatedCostManual: manualCost,
    ...financials,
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
  comments: WorkOrderComment[];
  panelSummary: WorkOrderPanelSummary[];
  links: WorkOrderLinkedRecords;
} | null> {
  if (!UUID_PATTERN.test(workOrderId)) return null;
  const db = getDb();
  const { rows } = await db.query<Row>(
    `SELECT w.*, v.plate_display, v.make || ' ' || v.model AS vehicle_model,
            v.color AS vehicle_color, v.body_type AS vehicle_body_type,
            c.name AS customer_name, c.phone AS customer_phone, c.email AS customer_email,
            p.name AS technician_name,
            q.quote_number AS quote_number, q.status AS quote_status,
            q.deposit_amount AS quote_deposit_amount, q.deposit_status AS quote_deposit_status,
            qo.total_with_vat AS quote_total_with_vat,
            qo.taxable_base AS quote_taxable_base,
            qo.estimated_margin_amount AS quote_estimated_margin,
            CASE WHEN q.deposit_status = 'paid' THEN COALESCE(q.deposit_amount, 0) ELSE 0 END AS quote_deposit_paid
     FROM work_orders w
     JOIN vehicles v ON v.id = w.vehicle_id AND v.organization_id = w.organization_id
     JOIN customers c ON c.id = w.customer_id AND c.organization_id = w.organization_id
     LEFT JOIN profiles p ON p.id = w.primary_technician_id
     LEFT JOIN quotes q ON q.id = w.quote_id AND q.organization_id = w.organization_id
     LEFT JOIN quote_options qo ON qo.id = q.selected_option_id
     WHERE w.organization_id = $1 AND w.id = $2`,
    [organizationId, workOrderId]
  );
  if (rows.length === 0) return null;
  const woRow = rows[0];
  const workOrder = mapWorkOrder(woRow);

  const [
    { rows: phaseRows },
    { rows: checklistRows },
    { rows: entryRows },
    { rows: usageRows },
    { rows: commentRows },
    { rows: panelRows },
    { rows: panelTimeRows },
    { rows: appointmentRows },
    { rows: qcRows },
    { rows: deliveryRows },
    { rows: invoiceRows },
    { rows: warrantyRows },
    { rows: checkinRows },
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
      `SELECT mu.*, m.roll_width_meters, m.cost_per_meter, m.supplier_name AS material_supplier
       FROM work_order_material_usages mu
       LEFT JOIN materials m ON m.id = mu.material_id AND m.organization_id = $2
       WHERE mu.work_order_id = $1 ORDER BY mu.created_at DESC`,
      [workOrderId, organizationId]
    ),
    db.query<Row>(
      `SELECT id, work_order_id, author_profile_id, author_name, body, created_at
       FROM work_order_comments
       WHERE organization_id = $1 AND work_order_id = $2
       ORDER BY created_at DESC`,
      [organizationId, workOrderId]
    ),
    db.query<Row>(
      `SELECT panel_code, status FROM work_order_panels
       WHERE organization_id = $1 AND work_order_id = $2`,
      [organizationId, workOrderId]
    ),
    db.query<Row>(
      `SELECT panel_code, source, started_at, ended_at, minutes, technician_name, created_at
       FROM work_order_panel_time_entries
       WHERE organization_id = $1 AND work_order_id = $2
       ORDER BY created_at DESC`,
      [organizationId, workOrderId]
    ),
    db.query<Row>(
      `SELECT a.id, a.start_time, a.end_time, a.status, a.estimated_hours, b.name AS bay_name
       FROM appointments a
       LEFT JOIN bays b ON b.id = a.bay_id AND b.organization_id = a.organization_id
       WHERE a.organization_id = $1
         AND (
           a.vehicle_id = $2
           OR ($3::uuid IS NOT NULL AND a.quote_id = $3::uuid)
         )
       ORDER BY a.start_time DESC
       LIMIT 8`,
      [organizationId, workOrder.vehicleId, workOrder.quoteId ?? null]
    ),
    db.query<Row>(
      `SELECT id, status, certificate_number, approved_at
       FROM qc_inspections
       WHERE work_order_id = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [workOrderId]
    ),
    db.query<Row>(
      `SELECT id, delivered_at, receiver_name
       FROM deliveries
       WHERE organization_id = $1 AND work_order_id = $2
       ORDER BY delivered_at DESC`,
      [organizationId, workOrderId]
    ),
    db.query<Row>(
      `SELECT id, invoice_number, payment_status, total_amount, issued_at
       FROM invoices
       WHERE organization_id = $1 AND work_order_id = $2
       ORDER BY issued_at DESC`,
      [organizationId, workOrderId]
    ),
    db.query<Row>(
      `SELECT id, certificate_number, material_name, warranty_years, status
       FROM warranties
       WHERE organization_id = $1 AND work_order_id = $2
       ORDER BY starts_at DESC`,
      [organizationId, workOrderId]
    ),
    workOrder.checkinId
      ? db.query<Row>(
          `SELECT id, status, created_at FROM checkins
           WHERE organization_id = $1 AND id = $2 LIMIT 1`,
          [organizationId, workOrder.checkinId]
        )
      : Promise.resolve({ rows: [] as Row[] }),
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
    supplierName: r.material_supplier ? String(r.material_supplier) : undefined,
    estimatedMeters: num(r.estimated_meters),
    actualMeters: num(r.actual_meters),
    scrapPercentage: num(r.scrap_percentage),
    rollWidthMeters: num(r.roll_width_meters ?? 1.52),
    costPerMeter: num(r.cost_per_meter),
  }));

  const comments: WorkOrderComment[] = commentRows.map((r) => ({
    id: String(r.id),
    workOrderId: String(r.work_order_id),
    authorProfileId: r.author_profile_id ? String(r.author_profile_id) : undefined,
    authorName: String(r.author_name),
    body: String(r.body),
    createdAt: iso(r.created_at),
  }));

  const panelMap = new Map<string, WorkOrderPanelSummary>();
  for (const r of panelRows) {
    const code = String(r.panel_code);
    panelMap.set(code, {
      panelCode: code,
      status: r.status === "completed" ? "completed" : "in_progress",
      totalMinutes: 0,
      hasRunningTimer: false,
    });
  }
  for (const r of panelTimeRows) {
    const code = String(r.panel_code);
    let summary = panelMap.get(code);
    if (!summary) {
      summary = {
        panelCode: code,
        status: "in_progress",
        totalMinutes: 0,
        hasRunningTimer: false,
      };
      panelMap.set(code, summary);
    }
    if (r.source === "timer" && !r.ended_at) {
      summary.hasRunningTimer = true;
    }
    summary.totalMinutes += num(r.minutes);
    if (!summary.lastTechnicianName && r.technician_name) {
      summary.lastTechnicianName = String(r.technician_name);
    }
  }
  const panelSummary = Array.from(panelMap.values()).map((p) => ({
    ...p,
    totalMinutes: Math.round(p.totalMinutes * 10) / 10,
  }));

  const links: WorkOrderLinkedRecords = {
    customer: {
      id: workOrder.customerId,
      name: workOrder.customerName,
      phone: woRow.customer_phone ? String(woRow.customer_phone) : undefined,
      email: woRow.customer_email ? String(woRow.customer_email) : undefined,
    },
    vehicle: {
      id: workOrder.vehicleId,
      plate: workOrder.vehiclePlate,
      makeModel: workOrder.vehicleModel,
      color: woRow.vehicle_color ? String(woRow.vehicle_color) : undefined,
      bodyType: woRow.vehicle_body_type ? String(woRow.vehicle_body_type) : undefined,
    },
    quote: workOrder.quoteId
      ? {
          id: workOrder.quoteId,
          quoteNumber: String(woRow.quote_number ?? "Orçamento"),
          status: String(woRow.quote_status ?? ""),
          totalWithVat:
            woRow.quote_total_with_vat !== null && woRow.quote_total_with_vat !== undefined
              ? num(woRow.quote_total_with_vat)
              : undefined,
          depositAmount:
            woRow.quote_deposit_amount !== null && woRow.quote_deposit_amount !== undefined
              ? num(woRow.quote_deposit_amount)
              : undefined,
          depositStatus: woRow.quote_deposit_status
            ? String(woRow.quote_deposit_status)
            : undefined,
        }
      : undefined,
    checkin: checkinRows[0]
      ? {
          id: String(checkinRows[0].id),
          status: String(checkinRows[0].status),
          createdAt: iso(checkinRows[0].created_at),
        }
      : undefined,
    appointments: appointmentRows.map((a) => ({
      id: String(a.id),
      startTime: iso(a.start_time),
      endTime: iso(a.end_time),
      status: String(a.status),
      bayName: String(a.bay_name ?? "Baia"),
      estimatedHours: num(a.estimated_hours),
    })),
    qcInspection: qcRows[0]
      ? {
          id: String(qcRows[0].id),
          status: String(qcRows[0].status),
          certificateNumber: qcRows[0].certificate_number
            ? String(qcRows[0].certificate_number)
            : undefined,
          approvedAt: qcRows[0].approved_at ? iso(qcRows[0].approved_at) : undefined,
        }
      : undefined,
    deliveries: deliveryRows.map((d) => ({
      id: String(d.id),
      deliveredAt: iso(d.delivered_at),
      receiverName: String(d.receiver_name),
    })),
    invoices: invoiceRows.map((inv) => ({
      id: String(inv.id),
      invoiceNumber: String(inv.invoice_number),
      paymentStatus: String(inv.payment_status),
      totalAmount:
        inv.total_amount !== null && inv.total_amount !== undefined
          ? num(inv.total_amount)
          : undefined,
      issuedAt: iso(inv.issued_at),
    })),
    warranties: warrantyRows.map((w) => ({
      id: String(w.id),
      certificateNumber: String(w.certificate_number),
      materialName: String(w.material_name),
      warrantyYears: num(w.warranty_years),
      status: String(w.status),
    })),
  };

  return {
    workOrder,
    phases,
    timeEntries,
    materialUsage,
    comments,
    panelSummary,
    links,
  };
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

export interface UpdateWorkOrderInput {
  serviceTitle?: string;
  status?: WorkOrder["status"];
  primaryTechnicianId?: string | null;
  estimatedHours?: number;
  materialCategory?: WorkOrder["materialCategory"] | null;
  supplierName?: string | null;
  workDoneSummary?: string | null;
  internalNotes?: string | null;
  agreedPriceWithVat?: number | null;
  estimatedCostManual?: number | null;
}

export async function updateWorkOrder(
  organizationId: string,
  workOrderId: string,
  input: UpdateWorkOrderInput,
  options: { allowFinancials: boolean }
): Promise<{ ok: boolean; error?: string }> {
  try {
    assertUuid(organizationId, "Organização");
    assertUuid(workOrderId, "Ordem de trabalho");
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Dados inválidos." };
  }

  const db = getDb();
  const client = (await db.connect()) as PoolClient;
  try {
    await waitForBootstrap(client);
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.current_organization_id', $1, true)", [
      organizationId,
    ]);

    const { rows: existingRows } = await client.query<Row>(
      `SELECT id, status FROM work_orders WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [workOrderId, organizationId]
    );
    if (existingRows.length === 0) {
      throw new Error("Ordem de trabalho não encontrada.");
    }

    const setClauses: string[] = [];
    const values: unknown[] = [workOrderId, organizationId];
    const pushParam = (sqlCol: string, value: unknown) => {
      values.push(value);
      setClauses.push(`${sqlCol} = $${values.length}`);
    };

    if (input.serviceTitle !== undefined) {
      const cleanTitle = input.serviceTitle.trim().slice(0, 255);
      if (!cleanTitle) throw new Error("O título do serviço é obrigatório.");
      pushParam("service_title", cleanTitle);
    }

    if (input.status !== undefined) {
      if (!VALID_STATUSES.includes(input.status)) {
        throw new Error("Estado inválido.");
      }
      if (input.status === "completed") {
        const { rows: phaseCounts } = await client.query<Row>(
          `SELECT count(*)::text AS total,
                  count(*) FILTER (WHERE ph.status = 'completed')::text AS done
           FROM work_order_phases ph
           JOIN work_orders w ON w.id = ph.work_order_id
           WHERE ph.work_order_id = $1 AND w.organization_id = $2`,
          [workOrderId, organizationId]
        );
        const total = Number(phaseCounts[0]?.total ?? 0);
        const done = Number(phaseCounts[0]?.done ?? 0);
        if (total === 0 || done < total) {
          throw new Error("Conclui todas as fases antes de fechar a ordem de trabalho.");
        }
      }
      pushParam("status", input.status);
      if (input.status === "completed") {
        setClauses.push("completed_at = COALESCE(completed_at, NOW())");
      } else {
        setClauses.push("completed_at = NULL");
      }
    }

    if (input.primaryTechnicianId !== undefined) {
      if (input.primaryTechnicianId === null || input.primaryTechnicianId === "") {
        pushParam("primary_technician_id", null);
      } else {
        assertUuid(input.primaryTechnicianId, "Técnico");
        const { rows: techRows } = await client.query<Row>(
          `SELECT profile_id FROM organization_memberships
           WHERE organization_id = $1 AND profile_id = $2 AND status = 'active' LIMIT 1`,
          [organizationId, input.primaryTechnicianId]
        );
        if (techRows.length === 0) {
          throw new Error("Técnico não encontrado nesta organização.");
        }
        pushParam("primary_technician_id", input.primaryTechnicianId);
      }
    }

    if (input.estimatedHours !== undefined) {
      const hours = Number(input.estimatedHours);
      if (!Number.isFinite(hours) || hours < 0 || hours > 999) {
        throw new Error("As horas previstas têm de estar entre 0 e 999.");
      }
      pushParam("estimated_hours", Math.round(hours * 100) / 100);
    }

    if (input.materialCategory !== undefined) {
      if (input.materialCategory === null || String(input.materialCategory) === "") {
        pushParam("material_category", null);
      } else if (VALID_WORK_ORDER_MATERIAL_CATEGORIES.includes(input.materialCategory)) {
        pushParam("material_category", input.materialCategory);
      } else {
        throw new Error("Tipo de material inválido.");
      }
    }

    if (input.supplierName !== undefined) {
      const cleanSupplier = input.supplierName?.trim().slice(0, 120) || null;
      pushParam("supplier_name", cleanSupplier);
    }

    if (input.workDoneSummary !== undefined) {
      const cleanSummary = input.workDoneSummary?.trim().slice(0, 4000) || null;
      pushParam("work_done_summary", cleanSummary);
    }

    if (input.internalNotes !== undefined) {
      const cleanNotes = input.internalNotes?.trim().slice(0, 4000) || null;
      pushParam("internal_notes", cleanNotes);
    }

    if (options.allowFinancials) {
      if (input.agreedPriceWithVat !== undefined) {
        if (input.agreedPriceWithVat === null) {
          pushParam("agreed_price_with_vat", null);
        } else {
          const val = Number(input.agreedPriceWithVat);
          if (!Number.isFinite(val) || val < 0 || val > 999999) {
            throw new Error("Valor acordado inválido.");
          }
          pushParam("agreed_price_with_vat", Math.round(val * 100) / 100);
        }
      }
      if (input.estimatedCostManual !== undefined) {
        if (input.estimatedCostManual === null) {
          pushParam("estimated_cost_manual", null);
        } else {
          const val = Number(input.estimatedCostManual);
          if (!Number.isFinite(val) || val < 0 || val > 999999) {
            throw new Error("Custo estimado inválido.");
          }
          pushParam("estimated_cost_manual", Math.round(val * 100) / 100);
        }
      }
    }

    if (setClauses.length === 0) {
      await client.query("COMMIT");
      return { ok: true };
    }

    setClauses.push("updated_at = NOW()");
    await client.query(
      `UPDATE work_orders SET ${setClauses.join(", ")} WHERE id = $1 AND organization_id = $2`,
      values
    );

    await client.query("COMMIT");
    return { ok: true };
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro ao atualizar a ordem de trabalho.",
    };
  } finally {
    client.release();
  }
}

export async function deleteWorkOrder(
  organizationId: string,
  workOrderId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    assertUuid(organizationId, "Organização");
    assertUuid(workOrderId, "Ordem de trabalho");
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Dados inválidos." };
  }

  const db = getDb();
  const client = (await db.connect()) as PoolClient;
  try {
    await waitForBootstrap(client);
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.current_organization_id', $1, true)", [
      organizationId,
    ]);

    const { rows: existing } = await client.query<Row>(
      `SELECT id FROM work_orders WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [workOrderId, organizationId]
    );
    if (existing.length === 0) {
      throw new Error("Ordem de trabalho não encontrada.");
    }

    const { rows: depRows } = await client.query<Row>(
      `SELECT
         (SELECT count(*)::int FROM invoices WHERE organization_id = $2 AND work_order_id = $1) AS invoices,
         (SELECT count(*)::int FROM deliveries WHERE organization_id = $2 AND work_order_id = $1) AS deliveries,
         (SELECT count(*)::int FROM warranties WHERE organization_id = $2 AND work_order_id = $1) AS warranties`,
      [workOrderId, organizationId]
    );

    const blockMessage = buildWorkOrderDeleteBlockMessage({
      invoices: Number(depRows[0]?.invoices ?? 0),
      deliveries: Number(depRows[0]?.deliveries ?? 0),
      warranties: Number(depRows[0]?.warranties ?? 0),
    });
    if (blockMessage) {
      throw new Error(blockMessage);
    }

    await client.query(
      `DELETE FROM work_orders WHERE id = $1 AND organization_id = $2`,
      [workOrderId, organizationId]
    );
    await client.query("COMMIT");
    return { ok: true };
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro ao eliminar a ordem de trabalho.",
    };
  } finally {
    client.release();
  }
}

export async function addWorkOrderComment(
  organizationId: string,
  workOrderId: string,
  author: { profileId?: string; name: string },
  body: string
): Promise<{ ok: true; comment: WorkOrderComment } | { ok: false; error: string }> {
  try {
    assertUuid(organizationId, "Organização");
    assertUuid(workOrderId, "Ordem de trabalho");
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Dados inválidos." };
  }

  const cleanBody = body.trim().slice(0, 2000);
  if (!cleanBody) {
    return { ok: false, error: "Escreve um comentário antes de enviar." };
  }
  const authorName = (author.name.trim() || "Equipa").slice(0, 100);
  const authorProfileId =
    author.profileId && UUID_PATTERN.test(author.profileId) ? author.profileId : null;

  const db = getDb();
  const client = (await db.connect()) as PoolClient;
  try {
    await waitForBootstrap(client);
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.current_organization_id', $1, true)", [
      organizationId,
    ]);

    const { rows: woRows } = await client.query<Row>(
      `SELECT id FROM work_orders WHERE id = $1 AND organization_id = $2`,
      [workOrderId, organizationId]
    );
    if (woRows.length === 0) {
      throw new Error("Ordem de trabalho não encontrada.");
    }

    const { rows } = await client.query<Row>(
      `INSERT INTO work_order_comments
         (organization_id, work_order_id, author_profile_id, author_name, body)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, work_order_id, author_profile_id, author_name, body, created_at`,
      [organizationId, workOrderId, authorProfileId, authorName, cleanBody]
    );

    await client.query("COMMIT");
    const r = rows[0];
    return {
      ok: true,
      comment: {
        id: String(r.id),
        workOrderId: String(r.work_order_id),
        authorProfileId: r.author_profile_id ? String(r.author_profile_id) : undefined,
        authorName: String(r.author_name),
        body: String(r.body),
        createdAt: iso(r.created_at),
      },
    };
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro ao adicionar comentário.",
    };
  } finally {
    client.release();
  }
}

export async function deleteWorkOrderComment(
  organizationId: string,
  workOrderId: string,
  commentId: string,
  actor: { profileId?: string; canManage: boolean }
): Promise<{ ok: boolean; error?: string }> {
  try {
    assertUuid(organizationId, "Organização");
    assertUuid(workOrderId, "Ordem de trabalho");
    assertUuid(commentId, "Comentário");
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Dados inválidos." };
  }

  const db = getDb();
  const client = (await db.connect()) as PoolClient;
  try {
    await waitForBootstrap(client);
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.current_organization_id', $1, true)", [
      organizationId,
    ]);

    const { rows } = await client.query<Row>(
      `SELECT id, author_profile_id FROM work_order_comments
       WHERE id = $1 AND work_order_id = $2 AND organization_id = $3`,
      [commentId, workOrderId, organizationId]
    );
    if (rows.length === 0) {
      throw new Error("Comentário não encontrado.");
    }
    const ownerId = rows[0].author_profile_id ? String(rows[0].author_profile_id) : null;
    if (!actor.canManage && (!actor.profileId || ownerId !== actor.profileId)) {
      throw new Error("Sem permissão para eliminar este comentário.");
    }

    await client.query(
      `DELETE FROM work_order_comments
       WHERE id = $1 AND work_order_id = $2 AND organization_id = $3`,
      [commentId, workOrderId, organizationId]
    );
    await client.query("COMMIT");
    return { ok: true };
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro ao eliminar comentário.",
    };
  } finally {
    client.release();
  }
}
