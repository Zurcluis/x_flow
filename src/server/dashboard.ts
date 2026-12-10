import { getDb } from "@/lib/db";
import { canSeeFinancials, type OrganizationRole } from "@/lib/roles";
import type { DashboardData } from "@/lib/demo-data/dashboard-data";
import {
  addCivilDays,
  civilDateFromKey,
  civilDateKey,
  civilToday,
  startOfCivilWeek,
  todayWorkshopDateKey,
  workshopDateKey,
  workshopIsoFromWallTime,
} from "@/domains/calendar/datetime";
import {
  appointmentAppearsOnDay,
  calculatePortugalWorkingHoursBetween,
} from "@/domains/calendar/holidays-pt";
import { listExternalCalendarEventsBetween } from "@/server/calendar/sync-repository";

const ROLE_LABELS: Record<OrganizationRole, string> = {
  admin: "Administrador",
  workshop_manager: "Gestor",
  technician: "Técnico",
  customer: "Cliente",
  b2b_user: "B2B",
};

export function formatLisbonTime(value: Date | string | null | undefined): string {
  if (value === null || value === undefined) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("pt-PT", {
    timeZone: "Europe/Lisbon",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatLisbonDateTime(
  value: Date | string | null | undefined
): string {
  if (value === null || value === undefined) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("pt-PT", {
    timeZone: "Europe/Lisbon",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export async function getDashboardData(
  organizationId: string,
  viewer: { name: string; role: OrganizationRole }
): Promise<DashboardData> {
  const db = getDb();
  const showFinancials = canSeeFinancials(viewer.role);

  type RevenueRow = { month: Date; total: string };
  type MarginRow = { month: Date; total: string; cost: string };

  const todayKey = todayWorkshopDateKey();
  const todayStartIso = workshopIsoFromWallTime(todayKey, "00:00") ?? `${todayKey}T00:00:00Z`;
  const tomorrowKey = civilDateKey(addCivilDays(civilDateFromKey(todayKey), 1));
  const todayEndIso =
    workshopIsoFromWallTime(tomorrowKey, "00:00") ?? `${tomorrowKey}T00:00:00Z`;

  // Todas as queries dependem apenas de organizationId/showFinancials — correm em paralelo.
  const [
    kpiRes,
    baysRes,
    capacityRes,
    activeWorksRes,
    agendaRes,
    externalTodayEvents,
    alertsRes,
    revenueRes,
    marginRes,
    qcRes,
    satisfactionRes,
    occupancyRes,
  ] = await Promise.all([
    db.query<{
      today_vehicles: number;
      pending_quotes: number;
      draft_quotes: number;
      new_leads: number;
      critical_stock: number;
      ready_for_delivery: number;
    }>(
      `SELECT
        (SELECT count(*)::int FROM work_orders
          WHERE organization_id = $1 AND status IN ('in_progress','waiting_parts','quality_control')) AS today_vehicles,
        (SELECT count(*)::int FROM quotes
          WHERE organization_id = $1 AND status IN ('sent','viewed')) AS pending_quotes,
        (SELECT count(*)::int FROM quotes
          WHERE organization_id = $1 AND status = 'draft') AS draft_quotes,
        (SELECT count(*)::int FROM website_leads
          WHERE organization_id = $1 AND status = 'new') AS new_leads,
        (SELECT count(*)::int FROM materials
          WHERE organization_id = $1 AND current_stock_meters < minimum_stock_alert_meters) AS critical_stock,
        (SELECT count(*)::int FROM work_orders w
          WHERE w.organization_id = $1 AND w.status = 'completed'
            AND NOT EXISTS (SELECT 1 FROM deliveries d WHERE d.work_order_id = w.id)) AS ready_for_delivery`,
      [organizationId]
    ),
    db.query<{ active_bays: number }>(
      `SELECT count(*) FILTER (WHERE status <> 'maintenance')::int AS active_bays
       FROM bays WHERE organization_id = $1`,
      [organizationId]
    ),
    db.query<{ booked: string | null }>(
      `SELECT SUM(estimated_hours) AS booked FROM appointments
       WHERE organization_id = $1
         AND start_time >= (date_trunc('week', NOW() AT TIME ZONE 'Europe/Lisbon') AT TIME ZONE 'Europe/Lisbon')
         AND start_time < ((date_trunc('week', NOW() AT TIME ZONE 'Europe/Lisbon') + interval '7 days') AT TIME ZONE 'Europe/Lisbon')
         AND status <> 'cancelled'`,
      [organizationId]
    ),
    db.query<{
      id: string;
      vehicle: string;
      service_title: string;
      status: string;
      technician: string | null;
      started_at: Date;
      progress_percentage: number;
    }>(
      `SELECT w.id, v.model || ' ' || v.make AS vehicle, w.service_title, w.status,
              p.name AS technician, w.started_at, w.progress_percentage
       FROM work_orders w
       JOIN vehicles v ON v.id = w.vehicle_id
       LEFT JOIN profiles p ON p.id = w.primary_technician_id
       WHERE w.organization_id = $1 AND w.status IN ('in_progress','waiting_parts','quality_control')
       ORDER BY w.started_at`,
      [organizationId]
    ),
    db.query<{
      id: string;
      start_time: Date;
      end_time: Date;
      plate: string | null;
      make: string | null;
      model: string | null;
      notes: string | null;
      service_type: string | null;
      technician: string | null;
      status: string;
    }>(
      `SELECT a.id, a.start_time, a.end_time, v.plate_display AS plate, v.make, v.model,
              a.notes, b.service_type, p.name AS technician, a.status
       FROM appointments a
       LEFT JOIN vehicles v ON v.id = a.vehicle_id
       LEFT JOIN bays b ON b.id = a.bay_id
       LEFT JOIN profiles p ON p.id = a.technician_id
       WHERE a.organization_id = $1
         AND a.status <> 'cancelled'
         AND a.start_time < $3
         AND a.end_time > $2
       ORDER BY a.start_time`,
      [organizationId, todayStartIso, todayEndIso]
    ),
    listExternalCalendarEventsBetween(
      organizationId,
      new Date(todayStartIso),
      new Date(todayEndIso)
    ),
    // X-Flow Intelligence — regras determinísticas sobre estado real
    db.query<{
      id: string;
      severity: "danger" | "warning" | "info";
      title: string;
      subtitle: string;
      href: string;
    }>(
      `SELECT * FROM (
      SELECT 'st' AS id, 'danger' AS severity,
        'Material abaixo do stock mínimo' AS title,
        count(*)::text || ' materiais precisam de reposição' AS subtitle,
        '/stock'::text AS href
      FROM materials WHERE organization_id = $1 AND current_stock_meters < minimum_stock_alert_meters
      HAVING count(*) > 0
      UNION ALL
      SELECT 'q', 'warning', 'Orçamentos sem resposta há mais de 4 dias',
        count(*)::text || ' orçamento(s) · ' || ROUND(SUM(o.total_with_vat))::text || ' € em jogo', '/quotes'
      FROM quotes q
      JOIN quote_options o ON o.quote_id = q.id AND o.is_recommended
      WHERE $2::boolean IS TRUE
        AND q.organization_id = $1 AND q.status IN ('sent','viewed')
        AND q.updated_at < NOW() - interval '4 days'
      HAVING count(*) > 0
      UNION ALL
      SELECT 'wo', 'danger', 'Trabalho a aguardar peças',
        w.work_order_number || ' — ' || v.make || ' ' || v.model, '/production'
      FROM work_orders w JOIN vehicles v ON v.id = w.vehicle_id
      WHERE w.organization_id = $1 AND w.status = 'waiting_parts'
      UNION ALL
      SELECT 'qc', 'info', 'Trabalho em correção de qualidade',
        w.work_order_number || ' — ' || v.make || ' ' || v.model, '/production'
      FROM work_orders w JOIN vehicles v ON v.id = w.vehicle_id
      WHERE w.organization_id = $1 AND w.status = 'quality_control'
      UNION ALL
      SELECT 'delay', 'warning', 'Trabalhos acima das horas previstas',
        count(*)::text || ' trabalho(s) com derrapagem de tempo', '/production'
      FROM work_orders
      WHERE organization_id = $1 AND status = 'in_progress' AND actual_hours_spent > estimated_hours * 0.5
      HAVING count(*) > 0
      UNION ALL
      SELECT 'd7-' || d.id::text, 'warning',
        'Follow-up D+7 pendente — ' || COALESCE(NULLIF(v.plate_display, ''), v.make || ' ' || v.model),
        c.name || ' · Enviar inquérito / Google Review em /deliveries (Abrir Pós-Venda)',
        '/deliveries'
      FROM deliveries d
      JOIN vehicles v ON v.id = d.vehicle_id AND v.organization_id = d.organization_id
      JOIN customers c ON c.id = d.customer_id AND c.organization_id = d.organization_id
      WHERE d.organization_id = $1
        AND d.delivered_at <= NOW() - INTERVAL '7 days'
        AND d.followup_d7_sent_at IS NULL
        AND d.satisfaction_submitted_at IS NULL
      UNION ALL
      SELECT 'd30-' || d.id::text, 'info',
        'Revisão D+30 — ' || COALESCE(NULLIF(v.plate_display, ''), v.make || ' ' || v.model),
        c.name || ' · Revisão gratuita de 30 dias · Agendar / Concluir D+30',
        '/deliveries'
      FROM deliveries d
      JOIN vehicles v ON v.id = d.vehicle_id AND v.organization_id = d.organization_id
      JOIN customers c ON c.id = d.customer_id AND c.organization_id = d.organization_id
      WHERE d.organization_id = $1
        AND d.review_d30_completed_at IS NULL
        AND (
          d.review_d30_scheduled_at <= NOW() + INTERVAL '3 days'
          OR d.delivered_at <= NOW() - INTERVAL '27 days'
        )
    ) alerts LIMIT 8`,
      [organizationId, showFinancials]
    ),
    showFinancials
      ? db.query<RevenueRow>(
          `SELECT date_trunc('month', issued_at) AS month, SUM(total_amount) AS total
           FROM invoices WHERE organization_id = $1 AND payment_status <> 'cancelled'
           GROUP BY 1 ORDER BY 1 DESC LIMIT 6`,
          [organizationId]
        )
      : Promise.resolve({ rows: [] as RevenueRow[] }),
    showFinancials
      ? db.query<MarginRow>(
          `SELECT date_trunc('month', q.created_at) AS month,
                  COALESCE(SUM(o.total_with_vat), 0) AS total,
                  COALESCE(SUM(o.estimated_cost), 0) AS cost
           FROM quote_options o
           JOIN quotes q ON q.id = o.quote_id
           WHERE q.organization_id = $1
             AND o.is_recommended
             AND q.created_at >= date_trunc('month', NOW()) - interval '5 months'
           GROUP BY 1 ORDER BY 1 DESC`,
          [organizationId]
        )
      : Promise.resolve({ rows: [] as MarginRow[] }),
    db.query<{ passed: number; total: number }>(
      `SELECT count(*) FILTER (WHERE q.status = 'passed')::int AS passed,
              count(*)::int AS total
       FROM qc_inspections q
       JOIN work_orders w ON w.id = q.work_order_id
       WHERE w.organization_id = $1`,
      [organizationId]
    ),
    db.query<{ avg_rating: string | null; reviews_count: number }>(
      `SELECT AVG(satisfaction_rating)::numeric(4,2) AS avg_rating,
              COUNT(*)::int AS reviews_count
       FROM deliveries
       WHERE organization_id = $1
         AND satisfaction_rating IS NOT NULL`,
      [organizationId]
    ),
    db.query<{ week: Date; booked: string }>(
      `SELECT date_trunc('week', start_time AT TIME ZONE 'Europe/Lisbon') AS week,
              SUM(estimated_hours) AS booked
       FROM appointments WHERE organization_id = $1
         AND start_time >= NOW() - interval '8 weeks'
       GROUP BY 1 ORDER BY 1`,
      [organizationId]
    ),
  ]);

  const k = kpiRes.rows[0];
  const activeBays = Number(baysRes.rows[0]?.active_bays ?? 0);
  const weekStart = startOfCivilWeek(civilToday());
  const weekStartKey = civilDateKey(weekStart);
  const weekEndKey = civilDateKey(addCivilDays(weekStart, 6));
  const weeklyHoursPerBay = calculatePortugalWorkingHoursBetween(weekStartKey, weekEndKey);
  const weeklyCapacityHours = activeBays * weeklyHoursPerBay;
  const bookedHours = Number(capacityRes.rows[0].booked ?? 0);
  const capacityPct =
    weeklyCapacityHours > 0
      ? Math.round((bookedHours / weeklyCapacityHours) * 100)
      : 0;

  let revenueSeries: number[] = [];
  let revenue = 0;
  let revenueChange = 0;
  let marginSeries: number[] = [];
  let marginValue = 0;
  let marginRate = 0;
  let marginChange = 0;

  if (showFinancials) {
    revenueSeries = revenueRes.rows.reverse().map((r) => Number(r.total));
    revenue = revenueSeries.at(-1) ?? 0;
    const prevRevenue = revenueSeries.at(-2) ?? 0;
    revenueChange =
      prevRevenue > 0
        ? Math.round(((revenue - prevRevenue) / prevRevenue) * 100)
        : 0;

    const marginRows = marginRes.rows.reverse();
    marginSeries = marginRows.map(
      (r) => Number(r.total) - Number(r.cost)
    );
    const currentMargin = marginRows.at(-1);
    marginValue = marginSeries.at(-1) ?? 0;
    const currentTotal = Number(currentMargin?.total ?? 0);
    marginRate =
      currentTotal > 0
        ? Math.round((marginValue / currentTotal) * 1000) / 10
        : 0;
    const prevMargin = marginSeries.at(-2) ?? 0;
    marginChange =
      prevMargin !== 0
        ? Math.round(((marginValue - prevMargin) / Math.abs(prevMargin)) * 100)
        : 0;
  }

  const qcTotal = qcRes.rows[0].total;
  const qcScore = qcTotal > 0 ? qcRes.rows[0].passed / qcTotal : 0;

  const reviewsCount = Number(satisfactionRes.rows[0]?.reviews_count ?? 0);
  const avgRating = Number(satisfactionRes.rows[0]?.avg_rating ?? 0);
  const customerSatisfaction =
    reviewsCount > 0
      ? {
          score: Math.round((avgRating / 5) * 100),
          maxScore: 100,
          changeScore: 0,
          reviewsCount,
          stars: Math.round(avgRating),
        }
      : {
          score: Math.round(qcScore * 100),
          maxScore: 100,
          changeScore: 0,
          reviewsCount: qcTotal,
          stars: Math.round(qcScore * 5),
        };

  const occupancyBars = occupancyRes.rows.map((r) =>
    weeklyCapacityHours > 0
      ? Math.round((Number(r.booked) / weeklyCapacityHours) * 100)
      : 0
  );

  const statusMap: Record<string, "Em Curso" | "A Guardar Peças" | "Concluído"> = {
    in_progress: "Em Curso",
    waiting_parts: "A Guardar Peças",
    quality_control: "Em Curso",
  };
  const agendaService: Record<string, string> = {
    ppf: "PPF",
    wrap: "Wrap",
    detailing: "Detailing",
    tint: "Tint",
    general: "Geral",
  };

  const nameParts = viewer.name.trim().split(/\s+/).filter(Boolean);
  const initials = nameParts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  const firstName = nameParts[0] ?? viewer.name;
  const capacityDetail =
    weeklyCapacityHours > 0
      ? `${bookedHours} de ${weeklyCapacityHours} horas`
      : "Sem capacidade configurada";

  return {
    user: {
      name: viewer.name,
      greeting: `Olá, ${firstName}`,
      role: ROLE_LABELS[viewer.role],
      initials: initials || "?",
      unreadNotifications: alertsRes.rows.length,
    },
    kpis: {
      todayVehicles: {
        count: k.today_vehicles,
        label: "Viaturas",
        linkText: "Ver detalhes",
        href: "/production",
      },
      pendingQuotes: {
        count: k.pending_quotes,
        label:
          k.draft_quotes + k.new_leads > 0
            ? `+${k.draft_quotes + k.new_leads} rasc./leads`
            : "Enviados",
        linkText: "Ver orçamentos",
        href: "/quotes",
      },
      weeklyCapacity: {
        percentage: capacityPct,
        detail: capacityDetail,
        linkText: "Ver calendário",
        href: "/calendar",
      },
      criticalStock: {
        count: k.critical_stock,
        label: "Itens",
        linkText: "Ver stock",
        href: "/stock",
      },
      todayDeliveries: {
        count: k.ready_for_delivery,
        label: "Prontas",
        linkText: "Ver entregas",
        href: "/deliveries",
      },
    },
    activeWorks: activeWorksRes.rows.map((r) => ({
      id: r.id,
      vehicle: r.vehicle,
      service: r.service_title,
      status: statusMap[r.status] ?? "Em Curso",
      technician: r.technician ?? "Sem técnico",
      startTime: formatLisbonTime(r.started_at),
      progress: r.progress_percentage,
    })),
    todayAgenda: [
      ...externalTodayEvents.map((ev) => ({
        id: `ext-${ev.id}`,
        time: ev.allDay ? "Dia todo" : formatLisbonTime(ev.startIso),
        vehicle: ev.title,
        service: "Google Calendar",
        technician: ev.location ?? "",
        status: "scheduled" as const,
      })),
      ...agendaRes.rows
        .filter((r) => {
          const sIso = new Date(r.start_time).toISOString();
          const eIso = new Date(r.end_time).toISOString();
          return appointmentAppearsOnDay(sIso, eIso, workshopDateKey(new Date(sIso)), todayKey);
        })
        .map((r) => {
          const vehicleLabel = [r.make, r.model].filter(Boolean).join(" ").trim();
          const label = vehicleLabel || r.notes?.trim() || "Serviço agendado";
          return {
            id: r.id,
            time: formatLisbonTime(r.start_time),
            vehicle: label,
            service: agendaService[r.service_type ?? ""] ?? "Geral",
            technician: r.technician ?? "",
            status:
              r.status === "completed"
                ? ("completed" as const)
                : r.status === "in_progress"
                  ? ("in_progress" as const)
                  : ("scheduled" as const),
          };
        }),
    ],
    intelligenceAlerts: alertsRes.rows,
    metrics: {
      monthlyRevenue: {
        value: revenue,
        changePercentage: revenueChange,
        comparisonText:
          revenueSeries.length > 0 ? "vs mês anterior" : "Sem faturação registada",
        sparkline: revenueSeries,
      },
      estimatedMargin: {
        value: marginValue,
        changePercentage: marginChange,
        marginRate,
        sparkline: marginSeries,
      },
      occupancyRate: {
        percentage: capacityPct,
        changePercentage: 0,
        hoursDetail: capacityDetail,
        barChart: occupancyBars,
      },
      customerSatisfaction,
    },
  };
}
