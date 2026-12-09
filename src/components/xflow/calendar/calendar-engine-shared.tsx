import React from "react";
import {
  Appointment,
  AppointmentStatus,
  CalendarSyncStatusSummary,
  ExternalCalendarEvent,
  WorkshopBay,
} from "@/domains/calendar/types";
import { getGoogleColorHex } from "@/domains/calendar/google-sync";
import { resolveInclusiveDaySpan, workshopMinutes } from "@/domains/calendar/datetime";
import type { BankAccount, TransactionCategory } from "@/domains/finance/types";

export type ViewMode = "month" | "week" | "day" | "agenda" | "mapa";

export interface EngineProps {
  initialAppointments: Appointment[];
  initialExternalEvents?: ExternalCalendarEvent[];
  initialSyncStatus?: CalendarSyncStatusSummary;
  autoSyncNeeded?: boolean;
  bays: WorkshopBay[];
  technicians: { id: string; name: string }[];
  customers?: { id: string; name: string }[];
  vehicles: {
    id: string;
    label: string;
    customerId: string | null;
    customerName?: string | null;
  }[];
  initialCreate?: { vehicleId?: string };
  canManageBays: boolean;
  canManageFinance?: boolean;
  financeAccounts?: BankAccount[];
  financeCategories?: TransactionCategory[];
  appointmentIncomeById?: Record<string, number>;
}

export interface SlotInfo {
  date: Date;
  hour: number;
  minutes: number;
  bayId?: string;
}

export interface ModalState {
  mode: "create" | "edit";
  appointment?: Appointment;
  slot?: SlotInfo;
  vehicleId?: string;
  convertingExternalEvent?: ExternalCalendarEvent;
}

export interface ExternalModalState {
  mode: "create" | "edit";
  event?: ExternalCalendarEvent;
  defaultDate?: string;
  defaultTime?: string;
}

export interface Feedback {
  tone: "success" | "error";
  message: string;
}

export const DAY_START_H = 7;
export const DAY_END_H = 20;
export const PX_PER_HOUR = 48;
export const SNAP_MINUTES = 30;

export const WEEKDAYS_SHORT = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
export const MONTHS = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

export const SERVICE_LABEL: Record<WorkshopBay["serviceType"], string> = {
  ppf: "PPF",
  wrap: "Wrap",
  detailing: "Detailing",
  tint: "Tint",
  general: "Geral",
};

export const STATUS_OPTIONS: Array<{ value: AppointmentStatus; label: string }> = [
  { value: "scheduled", label: "Agendada" },
  { value: "confirmed", label: "Confirmada" },
  { value: "in_progress", label: "Em curso" },
  { value: "completed", label: "Concluída" },
  { value: "no_show", label: "Não compareceu" },
];

export const dateHeadingFormatter = new Intl.DateTimeFormat("pt-PT", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

export const fullDateFormatter = new Intl.DateTimeFormat("pt-PT", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function formatHours(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}h`;
}

export function formatShortDate(dateKey: string): string {
  const [year, month, day] = dateKey.split("-");
  return `${day}/${month}/${year}`;
}

export function statusColor(status: AppointmentStatus): {
  bg: string;
  border: string;
  text: string;
  dot: string;
} {
  switch (status) {
    case "in_progress":
      return {
        bg: "bg-[#d3a548]/20",
        border: "border-[#d3a548]/70",
        text: "text-[#f7d46d]",
        dot: "bg-[#d3a548]",
      };
    case "confirmed":
      return {
        bg: "bg-[#6e93b5]/15",
        border: "border-[#6e93b5]/60",
        text: "text-[#9fc0dd]",
        dot: "bg-[#6e93b5]",
      };
    case "completed":
      return {
        bg: "bg-[#68a46b]/15",
        border: "border-[#68a46b]/60",
        text: "text-[#8cc78f]",
        dot: "bg-[#68a46b]",
      };
    case "no_show":
      return {
        bg: "bg-[#f05a50]/10",
        border: "border-[#f05a50]/40",
        text: "text-[#f78e85]",
        dot: "bg-[#f05a50]",
      };
    case "cancelled":
      return {
        bg: "bg-white/[0.03]",
        border: "border-white/[0.08]",
        text: "text-[#8a9092]",
        dot: "bg-[#5a6062]",
      };
    default:
      return {
        bg: "bg-white/[0.05]",
        border: "border-white/20",
        text: "text-[#f1ede5]",
        dot: "bg-[#a9adae]",
      };
  }
}

export function statusLabel(status: AppointmentStatus): string {
  return STATUS_OPTIONS.find((option) => option.value === status)?.label ?? "Cancelada";
}

export function badgeVariant(
  status: AppointmentStatus
): "default" | "in_progress" | "success" | "danger" | "outline" {
  if (status === "in_progress") return "in_progress";
  if (status === "completed") return "success";
  if (status === "no_show") return "danger";
  if (status === "confirmed") return "outline";
  return "default";
}

export function appointmentStart(appointment: Appointment): Date {
  return appointment.startIso
    ? new Date(appointment.startIso)
    : new Date(`${appointment.date}T${appointment.startTime}:00`);
}

export function appointmentDurationMs(appointment: Appointment): number {
  if (appointment.startIso && appointment.endIso) {
    const duration =
      new Date(appointment.endIso).getTime() - new Date(appointment.startIso).getTime();
    if (Number.isFinite(duration) && duration > 0) return duration;
  }
  return Math.max(1, appointment.estimatedHours || 1) * 3600000;
}

export type DayLayoutSource =
  | { kind: "appointment"; id: string; start: Date; durationMs: number; appointment: Appointment }
  | { kind: "external"; id: string; start: Date; durationMs: number; externalEvent: ExternalCalendarEvent };

export type PositionedDayItem = DayLayoutSource & {
  startMin: number;
  endMin: number;
  top: number;
  height: number;
  column: number;
  columns: number;
};

export function layoutDayItems(
  appointments: Appointment[],
  externalEvents: ExternalCalendarEvent[] = [],
  dayKey?: string
): PositionedDayItem[] {
  const dayStart = DAY_START_H * 60;
  const dayEnd = DAY_END_H * 60;

  const sources: DayLayoutSource[] = [
    ...appointments.map((appointment) => ({
      kind: "appointment" as const,
      id: appointment.id,
      start: appointmentStart(appointment),
      durationMs: appointmentDurationMs(appointment),
      appointment,
    })),
    ...externalEvents.map((externalEvent) => {
      const start = new Date(externalEvent.startIso);
      const end = new Date(externalEvent.endIso);
      const rawDuration = end.getTime() - start.getTime();
      return {
        kind: "external" as const,
        id: externalEvent.id,
        start,
        durationMs: externalEvent.allDay
          ? 60 * 60000
          : Number.isFinite(rawDuration) && rawDuration > 0
            ? rawDuration
            : 60 * 60000,
        externalEvent,
      };
    }),
  ];

  const intervals = sources
    .map((source) => {
      if (Number.isNaN(source.start.getTime())) return null;
      if (dayKey) {
        const span =
          source.kind === "appointment"
            ? resolveInclusiveDaySpan(
                source.appointment.startIso,
                source.appointment.endIso,
                source.appointment.date,
                false
              )
            : resolveInclusiveDaySpan(
                source.externalEvent.startIso,
                source.externalEvent.endIso,
                source.externalEvent.date,
                source.externalEvent.allDay
              );
        if (dayKey < span.startKey || dayKey > span.endKey) return null;
        if (span.endKey > span.startKey) {
          if (dayKey > span.startKey && dayKey < span.endKey) {
            return { ...source, startMin: dayStart, endMin: dayEnd };
          }
          if (dayKey === span.startKey) {
            const startMin =
              source.kind === "external" && source.externalEvent.allDay
                ? dayStart
                : workshopMinutes(source.start);
            return { ...source, startMin: Math.max(dayStart, startMin), endMin: dayEnd };
          }
          if (dayKey === span.endKey) {
            const endObj =
              source.kind === "appointment"
                ? new Date(source.start.getTime() + source.durationMs)
                : new Date(source.externalEvent.endIso);
            const rawEndMin = Number.isNaN(endObj.getTime())
              ? dayEnd
              : workshopMinutes(endObj);
            const endMin = Math.min(dayEnd, Math.max(dayStart + 30, rawEndMin));
            return { ...source, startMin: dayStart, endMin };
          }
        }
      }
      const startMin =
        source.kind === "external" && source.externalEvent.allDay
          ? dayStart
          : workshopMinutes(source.start);
      const durationMinutes = Math.max(30, Math.round(source.durationMs / 60000));
      const endMin = startMin + durationMinutes;
      if (startMin >= dayEnd || endMin <= dayStart) return null;
      return {
        ...source,
        startMin: Math.max(dayStart, startMin),
        endMin: Math.min(dayEnd, endMin),
      };
    })
    .filter((item): item is DayLayoutSource & { startMin: number; endMin: number } => item !== null)
    .sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);

  const positioned: PositionedDayItem[] = [];
  let cluster: typeof intervals = [];
  let clusterEnd = -1;

  const flush = () => {
    if (cluster.length === 0) return;
    const columnEnds: number[] = [];
    const placed = cluster.map((item) => {
      let column = columnEnds.findIndex((end) => end <= item.startMin);
      if (column === -1) {
        column = columnEnds.length;
        columnEnds.push(item.endMin);
      } else {
        columnEnds[column] = item.endMin;
      }
      return { ...item, column };
    });
    const columns = Math.max(1, columnEnds.length);
    for (const item of placed) {
      positioned.push({
        ...item,
        top: ((item.startMin - dayStart) / 60) * PX_PER_HOUR,
        height: Math.max(30, ((item.endMin - item.startMin) / 60) * PX_PER_HOUR),
        columns,
      });
    }
    cluster = [];
    clusterEnd = -1;
  };

  for (const interval of intervals) {
    if (cluster.length > 0 && interval.startMin >= clusterEnd) flush();
    cluster.push(interval);
    clusterEnd = Math.max(clusterEnd, interval.endMin);
  }
  flush();

  return positioned;
}

export function SummaryCard({
  label,
  value,
  detail,
  icon,
  children,
}: {
  label: string;
  value: string;
  detail: string;
  icon: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-white/[0.08] bg-[#101314] p-4">
      <div className="flex items-center justify-between text-xs text-[#a9adae]">
        <span>{label}</span>
        {icon}
      </div>
      <span className="text-2xl font-black tracking-tight text-[#f1ede5] tabular-nums">
        {value}
      </span>
      <span className="text-[11px] text-[#8a9092]">{detail}</span>
      {children}
    </div>
  );
}

export function MonthEventChip({
  appointment,
  onOpen,
  onDragStart,
  onDragEnd,
}: {
  appointment: Appointment;
  onOpen: (appointment: Appointment) => void;
  onDragStart: (appointment: Appointment, event: React.DragEvent<HTMLButtonElement>) => void;
  onDragEnd: () => void;
}) {
  const color = statusColor(appointment.status);
  const googleHex = getGoogleColorHex(appointment.colorId);
  return (
    <button
      type="button"
      draggable
      onDragStart={(event) => onDragStart(appointment, event)}
      onDragEnd={onDragEnd}
      onClick={(event) => {
        event.stopPropagation();
        onOpen(appointment);
      }}
      className={`w-full cursor-pointer truncate rounded-[6px] border px-1.5 py-0.5 text-left text-[11px] leading-tight ${color.bg} ${color.border} ${color.text} transition-all hover:brightness-125`}
      style={googleHex ? { borderLeftWidth: 3, borderLeftColor: googleHex } : undefined}
      title={`${appointment.startTime} · ${appointment.vehicleModel ? `${appointment.vehicleModel} (${appointment.vehiclePlate})` : appointment.serviceTitle} · ${appointment.customerName} · ${appointment.bayName}`}
    >
      <span className="mr-1 font-mono font-bold">{appointment.startTime}</span>
      {appointment.vehiclePlate || appointment.serviceTitle} · {appointment.customerName}
    </button>
  );
}

export function MonthExternalEventChip({
  event,
  onOpen,
  onDragStart,
  onDragEnd,
}: {
  event: ExternalCalendarEvent;
  onOpen: (event: ExternalCalendarEvent) => void;
  onDragStart: (event: ExternalCalendarEvent, dragEvent: React.DragEvent<HTMLButtonElement>) => void;
  onDragEnd: () => void;
}) {
  const googleHex = getGoogleColorHex(event.colorId);
  return (
    <button
      type="button"
      draggable={!event.allDay}
      onDragStart={(dragEvent) => onDragStart(event, dragEvent)}
      onDragEnd={onDragEnd}
      onClick={(clickEvent) => {
        clickEvent.stopPropagation();
        onOpen(event);
      }}
      className="w-full cursor-pointer truncate rounded-[6px] border border-dashed border-[#6e93b5]/60 bg-[#6e93b5]/15 px-1.5 py-0.5 text-left text-[11px] leading-tight text-[#b7d3eb] transition-all hover:brightness-125"
      style={googleHex ? { borderLeftWidth: 3, borderLeftStyle: "solid", borderLeftColor: googleHex } : undefined}
      title={`${event.allDay ? "Dia inteiro" : `${event.startTime}–${event.endTime}`} · Google Calendar: ${event.title}`}
    >
      <span className="mr-1 font-mono font-bold">
        {event.allDay ? "Dia" : event.startTime}
      </span>
      <span className="mr-1 rounded bg-[#6e93b5]/25 px-1 text-[9px] font-bold uppercase">
        G
      </span>
      {event.title}
    </button>
  );
}

export const DEFAULT_SYNC_STATUS: CalendarSyncStatusSummary = {
  configured: false,
  connected: false,
  status: "disconnected",
  selectedCalendarId: "primary",
  pendingCount: 0,
  errorCount: 0,
  conflictCount: 0,
  watchActive: false,
};

