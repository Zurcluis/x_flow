import type { AssistantBriefing, AssistantItem } from "@/domains/assistant/types";
import {
  LEAD_CHANNEL_LABELS,
  LEAD_STATUS_LABELS,
  type LeadItem,
  type LeadSummaryMetrics,
} from "@/domains/leads/types";
import type { MyDayData } from "@/server/myday";
import type { WeeklyForecastSummary } from "@/domains/timebook/forecast";
import type { TrackableWorkOrder } from "@/domains/timebook/types";

export const MUSE_AUTO_MARKER = "[X-Flow Auto]";
export const MUSE_SUBJECT_PREFIX = "[X-Flow]";
export const DEFAULT_MUSE_TIMEZONE = "Europe/Lisbon";

export const MUSE_CADENCE_OPTIONS = [
  { minutes: 15, label: "A cada 15 minutos" },
  { minutes: 30, label: "A cada 30 minutos" },
  { minutes: 60, label: "A cada 1 hora (Recomendado)" },
  { minutes: 120, label: "A cada 2 horas" },
  { minutes: 240, label: "A cada 4 horas" },
  { minutes: 1440, label: "1x por dia" },
] as const;

export type MuseCadenceMinutes = (typeof MUSE_CADENCE_OPTIONS)[number]["minutes"];

function getLisbonParts(now: Date, timeZone = DEFAULT_MUSE_TIMEZONE): {
  weekdayShort: string;
  dateStr: string;
  timeStr: string;
  minutesOfDay: number;
} {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const hour = Number(get("hour"));
  const minute = Number(get("minute"));
  return {
    weekdayShort: get("weekday"),
    dateStr: `${get("year")}-${get("month")}-${get("day")}`,
    timeStr: `${get("hour")}:${get("minute")}`,
    minutesOfDay: hour * 60 + minute,
  };
}

/**
 * Horário da oficina X-Motion:
 * - Seg–Sex: 08:30–17:30
 * - Sábado: 09:00–13:00
 * - Domingo: fechado
 */
export function isWithinWorkshopWindow(now: Date, timeZone = DEFAULT_MUSE_TIMEZONE): boolean {
  const { weekdayShort, minutesOfDay } = getLisbonParts(now, timeZone);
  if (weekdayShort === "Sun") return false;
  if (weekdayShort === "Sat") {
    return minutesOfDay >= 9 * 60 && minutesOfDay <= 13 * 60;
  }
  return minutesOfDay >= 8 * 60 + 30 && minutesOfDay <= 17 * 60 + 30;
}

export function isBriefingDue(params: {
  enabled: boolean;
  sendBriefing: boolean;
  cadenceMinutes: number;
  lastBriefingAt: string | Date | null;
  now: Date;
  workshopHoursOnly: boolean;
  timeZone?: string;
}): boolean {
  if (!params.enabled || !params.sendBriefing) return false;
  if (params.workshopHoursOnly && !isWithinWorkshopWindow(params.now, params.timeZone)) {
    return false;
  }
  if (!params.lastBriefingAt) return true;

  const last =
    params.lastBriefingAt instanceof Date
      ? params.lastBriefingAt
      : new Date(params.lastBriefingAt);
  if (Number.isNaN(last.getTime())) return true;

  const elapsedMs = params.now.getTime() - last.getTime();
  return elapsedMs >= params.cadenceMinutes * 60_000;
}

export function isMuseActionableEmail(msg: {
  messageId?: string;
  sender?: string | null;
  subject?: string | null;
  messageText?: string | null;
}): boolean {
  if (!msg.messageId) return false;

  const sender = (msg.sender ?? "").toLowerCase();
  const subject = msg.subject ?? "";
  const body = msg.messageText ?? "";

  if (
    sender.includes("mailer-daemon@") ||
    sender.includes("postmaster@") ||
    subject.toLowerCase().includes("delivery status notification")
  ) {
    return false;
  }

  if (subject.trim().startsWith(MUSE_SUBJECT_PREFIX)) {
    return false;
  }

  if (
    body.includes(MUSE_AUTO_MARKER) ||
    body.includes("Ligação confirmada do lado do X-Flow!")
  ) {
    return false;
  }

  return true;
}

function formatSection(title: string, items: AssistantItem[], maxItems = 8): string[] {
  if (items.length === 0) return [];
  const lines = [`## ${title}`];
  for (const item of items.slice(0, maxItems)) {
    const timePart = item.time ? `[${item.time}] ` : "";
    const detailPart = item.detail ? ` — ${item.detail}` : "";
    lines.push(`- ${timePart}${item.title}${detailPart}`);
  }
  if (items.length > maxItems) {
    lines.push(`- ... e mais ${items.length - maxItems} registo(s).`);
  }
  lines.push("");
  return lines;
}

export function formatMuseBriefingEmail(briefing: AssistantBriefing): {
  subject: string;
  body: string;
} {
  const generated = new Date(briefing.generatedAt);
  const { dateStr, timeStr } = getLisbonParts(
    Number.isNaN(generated.getTime()) ? new Date() : generated,
    briefing.timezone || DEFAULT_MUSE_TIMEZONE
  );

  const subject = `${MUSE_SUBJECT_PREFIX} Atualização da Oficina — ${dateStr} ${timeStr}`;

  const sections: string[] = [
    `Atualização automática do X-Flow (${dateStr} às ${timeStr}, ${briefing.timezone || DEFAULT_MUSE_TIMEZONE})`,
    "",
    briefing.narration,
    "",
    ...formatSection("Prioridades", briefing.priorities),
    ...formatSection("Agenda de Hoje", briefing.agenda),
    ...formatSection("Trabalhos em Curso", briefing.activeWorks),
    ...formatSection("Bloqueios / Espera de Peças", briefing.blocked),
    ...formatSection("Controlo de Qualidade", briefing.quality),
    ...formatSection("Entregas", briefing.deliveries),
    ...formatSection("Orçamentos Pendentes", briefing.quotes),
    ...formatSection("Alertas de Stock", briefing.stock),
  ];

  if (!briefing.hasAnyData) {
    sections.push("Sem registos operacionais ativos neste momento.", "");
  }

  sections.push("---", "Responde a este email na etiqueta xflow se precisares de consultar algum detalhe.", MUSE_AUTO_MARKER);

  return {
    subject,
    body: sections.join("\n"),
  };
}

export interface MuseDigestInput {
  now: Date;
  timeZone?: string;
  myDay: MyDayData;
  leadsSummary: LeadSummaryMetrics;
  leads: LeadItem[];
  timeBookForecast?: WeeklyForecastSummary | null;
  nextWeekForecast?: WeeklyForecastSummary | null;
  timeBookOrders?: TrackableWorkOrder[];
  actualHoursByOrderId?: Record<string, number>;
}

function formatShortLisbonDateTime(isoStr: string | null, tz: string): string | null {
  if (!isoStr) return null;
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat("pt-PT", {
    timeZone: tz,
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")}/${get("month")} ${get("hour")}:${get("minute")}`;
}

function formatWeekForecastLines(
  title: string,
  f: WeeklyForecastSummary,
  includePast = false
): string[] {
  const out: string[] = [
    `${title} (${f.weekStartKey} a ${f.weekEndKey}): ${f.allocatedHours}h alocadas / ${f.totalCapacityHours}h capacidade · ${f.freeHours}h livres (${f.occupancyPercentage}% ocupação · ${f.remainingFreeFromNowHours}h livres desde agora)`,
  ];
  for (const day of f.days) {
    if (!includePast && day.isPast) continue;
    const jobsText =
      day.jobs.length > 0
        ? ` — [${day.jobs.map((j) => `${j.label} (${j.hours}h)`).join("; ")}]`
        : "";
    out.push(
      `- ${day.dateKey}: ${day.bookedHours}h/${day.capacityHours}h · ${day.remainingFreeFromNowHours}h livres${day.isHoliday ? " [Feriado]" : ""}${jobsText}`
    );
  }
  return out;
}

export function formatMuseDigestEmail(input: MuseDigestInput): {
  subject: string;
  body: string;
  shortSummary: string;
} {
  const tz = input.timeZone || DEFAULT_MUSE_TIMEZONE;
  const { dateStr, timeStr } = getLisbonParts(input.now, tz);
  const subject = `${MUSE_SUBJECT_PREFIX} Resumo Agenda · O Meu Dia · Leads — ${dateStr} ${timeStr}`;

  const lines: string[] = [
    `Resumo automático do X-Flow (${dateStr} às ${timeStr}, ${tz})`,
    "",
  ];

  // 1) Agenda (/calendar)
  lines.push("## Agenda");
  if (input.myDay.todayHolidayName) {
    lines.push(`- Feriado hoje: ${input.myDay.todayHolidayName}`);
  } else if (input.myDay.todayIsSunday) {
    lines.push("- Domingo (oficina encerrada por defeito)");
  }

  if (input.myDay.upcoming.length === 0 && input.myDay.calendarEvents.length === 0) {
    lines.push("- Sem marcações nem eventos Google Calendar para hoje.");
  } else {
    for (const appt of input.myDay.upcoming) {
      const bay = appt.bayName ? ` · ${appt.bayName}` : "";
      const plate = appt.plate ? ` (${appt.plate})` : "";
      lines.push(
        `- [${appt.time}–${appt.endTime}] ${appt.serviceTitle}${plate ? ` · ${appt.vehicleModel}${plate}` : ""} — ${appt.customerName}${bay} [${appt.status}]`
      );
    }
    for (const ev of input.myDay.calendarEvents) {
      lines.push(`- [Google Calendar] ${ev.title}`);
    }
  }

  if (input.myDay.nextDays.length > 0) {
    lines.push("Próximos dias:");
    for (const next of input.myDay.nextDays.slice(0, 8)) {
      const bay = next.bayName ? ` · ${next.bayName}` : "";
      lines.push(`- ${next.dateKey} [${next.time}] ${next.title} — ${next.customerName}${bay}`);
    }
  }
  lines.push("");

  // 2) O Meu Dia (/my-day)
  lines.push("## O Meu Dia");
  if (input.myDay.activeTask) {
    const t = input.myDay.activeTask;
    lines.push(
      `- Tarefa ativa: ${t.vehicleModel} (${t.plate}) · ${t.serviceTitle} (${t.progress}% · ${t.actualHours.toFixed(1)}h/${t.estimatedHours.toFixed(1)}h)`
    );
  } else {
    lines.push("- Sem tarefa em curso atribuída neste momento.");
  }

  const adm = input.myDay.adminSummary;
  lines.push(
    `- Rotina 08:30–09:30: ${adm.hasMorningRoutineBlock ? "Reservada" : "Livre"} · Orçamentos (rascunho/enviados): ${adm.draftQuotesCount}/${adm.sentQuotesCount} · Faturas pendentes: ${adm.pendingInvoicesCount}`
  );

  if (input.myDay.notes.length > 0) {
    lines.push("Notas do dia:");
    for (const note of input.myDay.notes.slice(0, 6)) {
      const kind = note.pinned ? "[Fixada] " : "";
      lines.push(`- ${kind}${note.title || "(sem título)"}`);
    }
  } else {
    lines.push("- Sem notas abertas.");
  }
  lines.push("");

  // 3) Centro de Leads (/leads)
  const s = input.leadsSummary;
  lines.push("## Centro de Leads");
  lines.push(
    `- Resumo: ${s.activePipelineCount} ativas · ${s.newCount} novas · ${s.slaAlertCount} SLA em alerta · ${s.urgentThisMonthCount} urgentes este mês · ${s.wonCount} adjudicadas`
  );

  const activeLeads = input.leads.filter(
    (l) => l.status !== "won" && l.status !== "lost" && l.status !== "spam" && l.status !== "duplicate"
  );
  if (activeLeads.length === 0) {
    lines.push("- Sem leads ativas no pipeline.");
  } else {
    for (const lead of activeLeads.slice(0, 10)) {
      const statusLabel = LEAD_STATUS_LABELS[lead.status] ?? lead.status;
      const channelLabel = LEAD_CHANNEL_LABELS[lead.sourceChannel] ?? lead.sourceChannel;
      const vehicle = lead.vehicleText || "Viatura por indicar";
      const service = lead.serviceRequested || "Serviço por indicar";
      lines.push(
        `- [${lead.reference}] ${lead.contactName} — ${vehicle} (${service}) · ${statusLabel} · ${channelLabel}`
      );
    }
    if (activeLeads.length > 10) {
      lines.push(`- ... e mais ${activeLeads.length - 10} lead(s) ativa(s).`);
    }
  }
  lines.push("");

  // 4) Time Book — Previsões (/time-book)
  if (
    input.timeBookForecast ||
    input.nextWeekForecast ||
    (input.timeBookOrders && input.timeBookOrders.length > 0)
  ) {
    lines.push("## Time Book (Previsões)");
    if (input.timeBookForecast) {
      lines.push(...formatWeekForecastLines("Semana atual", input.timeBookForecast));
    }
    if (input.nextWeekForecast) {
      lines.push(...formatWeekForecastLines("Próxima semana", input.nextWeekForecast, true));
    }
    if (input.timeBookOrders && input.timeBookOrders.length > 0) {
      lines.push("Viaturas/obras no Time Book (ligadas à Agenda):");
      for (const wo of input.timeBookOrders.slice(0, 12)) {
        const plate = wo.plateDisplay ? ` (${wo.plateDisplay})` : "";
        const startFmt = formatShortLisbonDateTime(wo.startTime, tz);
        const endFmt = formatShortLisbonDateTime(wo.endTime, tz);
        const schedulePart = startFmt
          ? `Agenda: ${startFmt}${endFmt ? ` → ${endFmt}` : ""}`
          : "Sem marcação na Agenda";
        const executed = Number(
          (wo.workOrderId ? input.actualHoursByOrderId?.[wo.workOrderId] : undefined) ??
            input.actualHoursByOrderId?.[wo.id] ??
            0
        );
        const remaining = Math.max(0, Math.round((wo.estimatedHours - executed) * 10) / 10);
        lines.push(
          `- ${wo.workOrderNumber}: ${wo.make} ${wo.model}${plate} · ${wo.serviceTitle} · ${wo.status} · ${executed}h/${wo.estimatedHours}h (${remaining}h restantes) · ${schedulePart}`
        );
      }
    }
    lines.push("");
  }

  lines.push(
    "---",
    "Responde a este email na etiqueta xflow para consultar Agenda, O Meu Dia, Centro de Leads ou Time Book (Previsões).",
    MUSE_AUTO_MARKER
  );

  const forecastPart = input.timeBookForecast
    ? ` · Time Book: ${input.timeBookForecast.remainingFreeFromNowHours}h livres esta semana`
    : "";
  const shortSummary = `Agenda: ${input.myDay.upcoming.length} hoje · O Meu Dia: ${input.myDay.notes.length} nota(s) · Leads: ${s.activePipelineCount} ativas (${s.newCount} novas)${forecastPart}`;

  return {
    subject,
    body: lines.join("\n"),
    shortSummary,
  };
}
