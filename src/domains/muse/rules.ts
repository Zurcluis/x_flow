import type { AssistantBriefing, AssistantItem } from "@/domains/assistant/types";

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
