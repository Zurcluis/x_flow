import { createHash } from "node:crypto";
import type {
  Appointment,
  AppointmentStatus,
  CalendarRemindersConfig,
  CalendarTransparency,
  CalendarVisibility,
} from "./types";
import {
  WORKSHOP_TIME_ZONE,
  addCivilDays,
  civilDateFromKey,
  civilDateKey,
  parseDateKey,
  workshopDateKey,
  workshopIsoFromWallTime,
  workshopTime,
} from "./datetime";

const STATUS_LABELS_PT: Record<AppointmentStatus, string> = {
  scheduled: "Agendada",
  confirmed: "Confirmada",
  in_progress: "Em curso",
  completed: "Concluída",
  cancelled: "Cancelada",
  no_show: "Não compareceu",
};

export interface GoogleColorPreset {
  id: string;
  label: string;
  hex: string;
}

export const GOOGLE_EVENT_COLORS: readonly GoogleColorPreset[] = [
  { id: "1", label: "Lavanda", hex: "#7986cb" },
  { id: "2", label: "Sálvia", hex: "#33b679" },
  { id: "3", label: "Uva", hex: "#8e24aa" },
  { id: "4", label: "Flamingo", hex: "#e67c73" },
  { id: "5", label: "Banana", hex: "#f6bf26" },
  { id: "6", label: "Tangerina", hex: "#f4511e" },
  { id: "7", label: "Pavão", hex: "#039be5" },
  { id: "8", label: "Grafite", hex: "#616161" },
  { id: "9", label: "Mirtilo", hex: "#3f51b5" },
  { id: "10", label: "Manjericão", hex: "#0b8043" },
  { id: "11", label: "Tomate", hex: "#d50000" },
] as const;

export function getGoogleColorHex(colorId: string | undefined): string | null {
  if (!colorId) return null;
  return GOOGLE_EVENT_COLORS.find((c) => c.id === colorId)?.hex ?? null;
}

export type RecurrencePreset =
  | "none"
  | "daily"
  | "weekly"
  | "biweekly"
  | "weekdays"
  | "monthly"
  | "yearly"
  | "custom";

export type RecurrenceFreq = "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
export type RecurrenceWeekday = "MO" | "TU" | "WE" | "TH" | "FR" | "SA" | "SU";
export type RecurrenceEndType = "never" | "on" | "after";

export interface CustomRecurrenceConfig {
  freq: RecurrenceFreq;
  interval: number;
  byDay: RecurrenceWeekday[];
  endType: RecurrenceEndType;
  untilDate?: string;
  count?: number;
}

export const RECURRENCE_OPTIONS: Array<{ value: RecurrencePreset; label: string }> = [
  { value: "none", label: "Não se repete" },
  { value: "daily", label: "Todos os dias" },
  { value: "weekly", label: "Todas as semanas" },
  { value: "biweekly", label: "A cada 2 semanas" },
  { value: "weekdays", label: "Todos os dias úteis (Seg a Sex)" },
  { value: "monthly", label: "Todos os meses" },
  { value: "yearly", label: "Todos os anos" },
  { value: "custom", label: "Personalizar…" },
];

export const WEEKDAY_ORDER: Array<{ code: RecurrenceWeekday; short: string; label: string }> = [
  { code: "SU", short: "D", label: "Domingo" },
  { code: "MO", short: "S", label: "Segunda" },
  { code: "TU", short: "T", label: "Terça" },
  { code: "WE", short: "Q", label: "Quarta" },
  { code: "TH", short: "Q", label: "Quinta" },
  { code: "FR", short: "S", label: "Sexta" },
  { code: "SA", short: "S", label: "Sábado" },
];

export function buildRruleFromPreset(
  preset: RecurrencePreset,
  count?: number | null
): string | null {
  if (preset === "none" || preset === "custom") return null;
  let core: string;
  switch (preset) {
    case "daily":
      core = "FREQ=DAILY";
      break;
    case "weekly":
      core = "FREQ=WEEKLY";
      break;
    case "biweekly":
      core = "FREQ=WEEKLY;INTERVAL=2";
      break;
    case "weekdays":
      core = "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR";
      break;
    case "monthly":
      core = "FREQ=MONTHLY";
      break;
    case "yearly":
      core = "FREQ=YEARLY";
      break;
  }
  const safeCount =
    typeof count === "number" && Number.isInteger(count) && count >= 1 && count <= 365
      ? `;COUNT=${count}`
      : "";
  return `RRULE:${core}${safeCount}`;
}

export function buildCustomRrule(config: CustomRecurrenceConfig): string {
  const interval = Math.max(1, Math.min(99, Math.floor(config.interval || 1)));
  const parts: string[] = [`FREQ=${config.freq}`];
  if (interval > 1) parts.push(`INTERVAL=${interval}`);
  if (config.freq === "WEEKLY" && config.byDay.length > 0) {
    const valid = config.byDay.filter((d) =>
      ["MO", "TU", "WE", "TH", "FR", "SA", "SU"].includes(d)
    );
    if (valid.length > 0) {
      parts.push(`BYDAY=${valid.join(",")}`);
    }
  }
  if (config.endType === "after") {
    const count = Math.max(1, Math.min(365, Math.floor(config.count || 1)));
    parts.push(`COUNT=${count}`);
  } else if (config.endType === "on" && config.untilDate && parseDateKey(config.untilDate)) {
    const compact = config.untilDate.replaceAll("-", "");
    parts.push(`UNTIL=${compact}T235959Z`);
  }
  return `RRULE:${parts.join(";")}`;
}

export function parseCustomRrule(rrule: string | undefined | null): CustomRecurrenceConfig {
  const defaults: CustomRecurrenceConfig = {
    freq: "WEEKLY",
    interval: 1,
    byDay: ["MO"],
    endType: "never",
  };
  if (!rrule) return defaults;
  const clean = rrule.replace(/^RRULE:/i, "").toUpperCase();
  const freqMatch = /FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)/.exec(clean);
  const intervalMatch = /INTERVAL=(\d+)/.exec(clean);
  const byDayMatch = /BYDAY=([A-Z,]+)/.exec(clean);
  const countMatch = /COUNT=(\d+)/.exec(clean);
  const untilMatch = /UNTIL=(\d{4})(\d{2})(\d{2})/.exec(clean);

  const freq = (freqMatch?.[1] as RecurrenceFreq | undefined) ?? "WEEKLY";
  const interval = intervalMatch ? Math.max(1, Number(intervalMatch[1])) : 1;
  const byDay = byDayMatch
    ? (byDayMatch[1]
        .split(",")
        .filter((d) =>
          ["MO", "TU", "WE", "TH", "FR", "SA", "SU"].includes(d)
        ) as RecurrenceWeekday[])
    : [];

  let endType: RecurrenceEndType = "never";
  let count: number | undefined;
  let untilDate: string | undefined;
  if (countMatch) {
    endType = "after";
    count = Number(countMatch[1]);
  } else if (untilMatch) {
    endType = "on";
    untilDate = `${untilMatch[1]}-${untilMatch[2]}-${untilMatch[3]}`;
  }

  return { freq, interval, byDay, endType, count, untilDate };
}

export function parseRruleToPreset(rrule: string | undefined | null): {
  preset: RecurrencePreset;
  count: number | null;
} {
  if (!rrule) return { preset: "none", count: null };
  const clean = rrule.replace(/^RRULE:/i, "").toUpperCase();
  const countMatch = /COUNT=(\d+)/.exec(clean);
  const count = countMatch ? Number(countMatch[1]) : null;
  const hasUntil = /UNTIL=/.test(clean);
  const intervalMatch = /INTERVAL=(\d+)/.exec(clean);
  const interval = intervalMatch ? Number(intervalMatch[1]) : 1;
  const byDayMatch = /BYDAY=([A-Z,]+)/.exec(clean);

  if (hasUntil) return { preset: "custom", count };
  if (clean.includes("BYDAY=MO,TU,WE,TH,FR") && interval === 1) {
    return { preset: "weekdays", count };
  }
  if (byDayMatch) return { preset: "custom", count };
  if (clean.includes("FREQ=WEEKLY") && interval === 2) {
    return { preset: "biweekly", count };
  }
  if (interval > 1) return { preset: "custom", count };
  if (clean.includes("FREQ=DAILY")) return { preset: "daily", count };
  if (clean.includes("FREQ=WEEKLY")) return { preset: "weekly", count };
  if (clean.includes("FREQ=MONTHLY")) return { preset: "monthly", count };
  if (clean.includes("FREQ=YEARLY")) return { preset: "yearly", count };
  return { preset: "custom", count };
}

export function describeRrulePt(rrule: string | undefined | null): string | null {
  if (!rrule) return null;
  const { preset, count } = parseRruleToPreset(rrule);
  if (preset === "none") return null;
  if (preset !== "custom") {
    const label = RECURRENCE_OPTIONS.find((o) => o.value === preset)?.label ?? "Recorrente";
    return count ? `${label} (${count}×)` : label;
  }
  const cfg = parseCustomRrule(rrule);
  const unitMap: Record<RecurrenceFreq, [string, string]> = {
    DAILY: ["dia", "dias"],
    WEEKLY: ["semana", "semanas"],
    MONTHLY: ["mês", "meses"],
    YEARLY: ["ano", "anos"],
  };
  const [sing, plur] = unitMap[cfg.freq];
  const base = cfg.interval === 1 ? `A cada ${sing}` : `A cada ${cfg.interval} ${plur}`;
  const daysPart =
    cfg.freq === "WEEKLY" && cfg.byDay.length > 0
      ? ` (${cfg.byDay
          .map((d) => WEEKDAY_ORDER.find((w) => w.code === d)?.label.slice(0, 3) ?? d)
          .join(", ")})`
      : "";
  const endPart =
    cfg.endType === "after" && cfg.count
      ? `, ${cfg.count}×`
      : cfg.endType === "on" && cfg.untilDate
        ? `, até ${cfg.untilDate}`
        : "";
  return `${base}${daysPart}${endPart}`;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeAttendeeEmails(raw: string | string[] | undefined | null): string[] {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : raw.split(/[,;\s]+/);
  const seen = new Set<string>();
  for (const item of items) {
    const clean = item.trim().toLowerCase();
    if (clean && EMAIL_PATTERN.test(clean)) {
      seen.add(clean);
    }
  }
  return [...seen];
}

export function mapAppointmentStatusLabelPt(status: AppointmentStatus): string {
  return STATUS_LABELS_PT[status] ?? "Agendada";
}

export interface GoogleEventCreatePayload {
  calendar_id: string;
  summary: string;
  description: string;
  location: string;
  start_datetime: string;
  end_datetime: string;
  timezone: string;
  create_meeting_room: boolean;
  send_updates: "all" | "none";
  color_id?: string;
  recurrence?: string[];
  attendees?: string[];
  reminders?: CalendarRemindersConfig;
  transparency: CalendarTransparency;
  visibility: CalendarVisibility;
  extended_properties: {
    private: Record<string, string>;
  };
}

export function buildGoogleEventTitle(appointment: Appointment): string {
  const plate = appointment.vehiclePlate ? ` (${appointment.vehiclePlate})` : "";
  const customer = appointment.customerName ? ` — ${appointment.customerName}` : "";
  return `[X-Flow] ${appointment.vehicleModel || "Viatura"}${plate}${customer}`.trim();
}

export function buildGoogleEventDescription(appointment: Appointment): string {
  const lines = [
    `Serviço: ${appointment.notes || appointment.serviceTitle || "Serviço agendado"}`,
    `Viatura: ${appointment.vehicleModel}${appointment.vehiclePlate ? ` (${appointment.vehiclePlate})` : ""}`,
    `Cliente: ${appointment.customerName || "—"}`,
    `Baia: ${appointment.bayName || "—"}`,
    `Técnico: ${appointment.technicianName || "Sem técnico"}`,
    `Estado X-Flow: ${mapAppointmentStatusLabelPt(appointment.status)}`,
    `Duração prevista: ${appointment.estimatedHours}h`,
  ];
  if (appointment.quoteNumber) {
    lines.push(`Orçamento: ${appointment.quoteNumber}`);
  }
  lines.push("", `[xflow_appointment_id:${appointment.id}]`);
  return lines.join("\n");
}

function resolveAppointmentIsoRange(appointment: Appointment): {
  startIso: string;
  endIso: string;
} {
  if (appointment.startIso && appointment.endIso) {
    return { startIso: appointment.startIso, endIso: appointment.endIso };
  }
  const fallbackStart =
    workshopIsoFromWallTime(appointment.date, appointment.startTime.slice(0, 5)) ??
    new Date().toISOString();
  const hours = Math.max(0.5, Number(appointment.estimatedHours) || 1);
  const fallbackEnd = new Date(new Date(fallbackStart).getTime() + hours * 3600_000).toISOString();
  return { startIso: fallbackStart, endIso: fallbackEnd };
}

export function buildGoogleEventPayloadFromAppointment(
  appointment: Appointment,
  calendarId = "primary"
): GoogleEventCreatePayload {
  const { startIso, endIso } = resolveAppointmentIsoRange(appointment);
  const attendees = normalizeAttendeeEmails(appointment.attendees);
  const recurrence = appointment.recurrenceRule ? [appointment.recurrenceRule] : undefined;
  return {
    calendar_id: calendarId,
    summary: buildGoogleEventTitle(appointment),
    description: buildGoogleEventDescription(appointment),
    location:
      appointment.location?.trim() ||
      (appointment.bayName ? `X-Motion — ${appointment.bayName}` : "X-Motion"),
    start_datetime: startIso,
    end_datetime: endIso,
    timezone: WORKSHOP_TIME_ZONE,
    create_meeting_room: Boolean(appointment.createMeetRoom),
    send_updates: attendees.length > 0 ? "all" : "none",
    color_id: appointment.colorId || undefined,
    recurrence,
    attendees: attendees.length > 0 ? attendees : undefined,
    reminders: appointment.reminders,
    transparency: appointment.transparency ?? "opaque",
    visibility: appointment.visibility ?? "default",
    extended_properties: {
      private: {
        xflow_appointment_id: appointment.id,
        xflow_org_id: appointment.organizationId,
      },
    },
  };
}

export function computeAppointmentSyncHash(appointment: Appointment): string {
  const { startIso, endIso } = resolveAppointmentIsoRange(appointment);
  const normalized = JSON.stringify({
    summary: buildGoogleEventTitle(appointment),
    description: buildGoogleEventDescription(appointment),
    location:
      appointment.location?.trim() ||
      (appointment.bayName ? `X-Motion — ${appointment.bayName}` : "X-Motion"),
    startIso: new Date(startIso).toISOString(),
    endIso: new Date(endIso).toISOString(),
    status: appointment.status === "cancelled" ? "cancelled" : "confirmed",
    colorId: appointment.colorId ?? null,
    recurrenceRule: appointment.recurrenceRule ?? null,
    attendees: normalizeAttendeeEmails(appointment.attendees),
    reminders: appointment.reminders ?? null,
    transparency: appointment.transparency ?? "opaque",
    visibility: appointment.visibility ?? "default",
    createMeetRoom: Boolean(appointment.createMeetRoom),
  });
  return createHash("sha256").update(normalized).digest("hex").slice(0, 32);
}

export interface ParsedGoogleEventBounds {
  startIso: string;
  endIso: string;
  date: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
}

export function parseGoogleEventDateBounds(
  rawStart?: { dateTime?: string; date?: string } | null,
  rawEnd?: { dateTime?: string; date?: string } | null
): ParsedGoogleEventBounds | null {
  if (!rawStart) return null;

  if (rawStart.dateTime) {
    const start = new Date(rawStart.dateTime);
    if (Number.isNaN(start.getTime())) return null;
    const rawEndDate = rawEnd?.dateTime ? new Date(rawEnd.dateTime) : null;
    const end =
      rawEndDate && !Number.isNaN(rawEndDate.getTime()) && rawEndDate.getTime() > start.getTime()
        ? rawEndDate
        : new Date(start.getTime() + 3600_000);
    return {
      startIso: start.toISOString(),
      endIso: end.toISOString(),
      date: workshopDateKey(start),
      startTime: workshopTime(start),
      endTime: workshopTime(end),
      allDay: false,
    };
  }

  if (rawStart.date && parseDateKey(rawStart.date)) {
    const startIso = workshopIsoFromWallTime(rawStart.date, "00:00");
    if (!startIso) return null;
    const nextDay = civilDateKey(addCivilDays(civilDateFromKey(rawStart.date), 1));
    const endKey =
      rawEnd?.date && parseDateKey(rawEnd.date) && rawEnd.date > rawStart.date
        ? rawEnd.date
        : nextDay;
    const endIso =
      workshopIsoFromWallTime(endKey, "00:00") ??
      new Date(new Date(startIso).getTime() + 86400_000).toISOString();
    return {
      startIso,
      endIso,
      date: rawStart.date,
      startTime: "00:00",
      endTime: "23:59",
      allDay: true,
    };
  }

  return null;
}

export function isWritableCalendarRole(accessRole: string | undefined): boolean {
  const role = (accessRole ?? "").toLowerCase();
  return role === "owner" || role === "writer";
}

export function shouldAutoSyncCalendar(
  lastSyncedAt: string | null | undefined,
  nowMs = Date.now(),
  staleMs = 15_000
): boolean {
  if (!lastSyncedAt) return true;
  const parsed = new Date(lastSyncedAt).getTime();
  if (Number.isNaN(parsed)) return true;
  return nowMs - parsed >= staleMs;
}

export function extractXflowAppointmentIdFromGoogleEvent(input: {
  extendedProperties?: { private?: Record<string, string> };
  description?: string;
}): string | null {
  const propId = input.extendedProperties?.private?.xflow_appointment_id?.trim();
  if (propId && /^[0-9a-f-]{36}$/i.test(propId)) return propId;
  if (input.description) {
    const match = /\[xflow_appointment_id:([0-9a-f-]{36})\]/i.exec(input.description);
    if (match) return match[1];
  }
  return null;
}

export function isSyncTokenExpiredError(message: string | undefined): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes("410") ||
    lower.includes("sync token") ||
    lower.includes("synctoken") ||
    lower.includes("full sync is required") ||
    lower.includes("resource is no longer available")
  );
}

export function extractGoogleServiceNotesFromDescription(
  description: string | undefined
): string | null {
  if (!description) return null;
  const firstLine = description
    .split(/\r?\n/)
    .find((line) => line.startsWith("Serviço:"));
  if (!firstLine) return null;
  const value = firstLine.slice("Serviço:".length).trim();
  return value || null;
}

export function resolvePublicWebhookBaseUrl(): string | null {
  const candidates = [
    process.env.NEXT_PUBLIC_APP_URL?.trim(),
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`
      : undefined,
    process.env.VERCEL_URL?.trim()
      ? `https://${process.env.VERCEL_URL.trim()}`
      : undefined,
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    try {
      const parsed = new URL(raw);
      if (
        parsed.protocol === "https:" &&
        parsed.hostname !== "localhost" &&
        parsed.hostname !== "127.0.0.1"
      ) {
        return parsed.origin;
      }
    } catch {
      // ignore invalid URL
    }
  }
  return null;
}

export function needsWatchRenewal(
  watchExpiration: string | null | undefined,
  nowMs = Date.now(),
  renewBeforeMs = 36 * 3600_000
): boolean {
  if (!watchExpiration) return true;
  const expMs = new Date(watchExpiration).getTime();
  if (Number.isNaN(expMs)) return true;
  return expMs - nowMs <= renewBeforeMs;
}
