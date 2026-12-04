"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  CalendarDays,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Euro,
  ExternalLink,
  Globe,
  List,
  Plus,
  RefreshCw,
  Repeat,
  Search,
  Trash2,
  Users,
  Video,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Appointment,
  AppointmentStatus,
  CalendarSyncStatusSummary,
  ExternalCalendarEvent,
  WORKSHOP_JOB_OPTIONS,
  WorkshopBay,
  isVehicleOptionalJob,
} from "@/domains/calendar/types";
import {
  getGoogleColorHex,
} from "@/domains/calendar/google-sync";
import {
  addCivilDays,
  civilDateFromKey,
  civilDateKey,
  civilToday,
  isoFromCivil,
  itemCoversDay,
  parseDateKey,
  parseTime,
  resolveInclusiveDaySpan,
  startOfCivilWeek,
  todayWorkshopDateKey,
  workshopDateKey,
  workshopIsoFromWallTime,
  workshopMinutes,
  workshopTime,
} from "@/domains/calendar/datetime";
import {
  SATURDAY_HOURS,
  WORKDAY_HOURS,
  calculatePortugalWorkHours,
  calculatePortugalWorkingHoursBetween,
  getPortugalHolidayName,
  isSaturdayDay,
  isSundayDay,
  type WorkingDaySpanSummary,
} from "@/domains/calendar/holidays-pt";
import { WorkshopMap } from "@/components/xflow/calendar/WorkshopMap";
import {
  ExternalEventModal,
  GoogleCalendarSettingsModal,
  GoogleEventOptionsPanel,
  GoogleEventRichFields,
  GoogleSyncStrip,
} from "@/components/xflow/calendar/GoogleCalendarModals";
import {
  cancelAppointmentAction,
  convertExternalEventToAppointmentAction,
  duplicateAppointmentAction,
  forceSaveAppointmentAction,
  moveAppointmentAction,
  moveExternalCalendarEventAction,
  retryAppointmentGoogleSyncAction,
  saveAppointmentAction,
  syncGoogleCalendarAction,
} from "@/app/actions/calendar";
import { createTransactionAction } from "@/app/actions/finance";
import {
  includedVatFromGross,
  inferServiceCategoryFromTitle,
} from "@/domains/finance/presentation";
import {
  SERVICE_CATEGORY_OPTIONS,
  type BankAccount,
  type TransactionCategory,
} from "@/domains/finance/types";
import { formatCurrency } from "@/lib/formatting";

type ViewMode = "month" | "week" | "day" | "agenda" | "mapa";

interface EngineProps {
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

interface SlotInfo {
  date: Date;
  hour: number;
  minutes: number;
  bayId?: string;
}

interface ModalState {
  mode: "create" | "edit";
  appointment?: Appointment;
  slot?: SlotInfo;
  vehicleId?: string;
  convertingExternalEvent?: ExternalCalendarEvent;
}

interface ExternalModalState {
  mode: "create" | "edit";
  event?: ExternalCalendarEvent;
  defaultDate?: string;
  defaultTime?: string;
}

interface Feedback {
  tone: "success" | "error";
  message: string;
}

const DAY_START_H = 7;
const DAY_END_H = 20;
const PX_PER_HOUR = 48;
const SNAP_MINUTES = 30;

const WEEKDAYS_SHORT = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const MONTHS = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

const SERVICE_LABEL: Record<WorkshopBay["serviceType"], string> = {
  ppf: "PPF",
  wrap: "Wrap",
  detailing: "Detailing",
  tint: "Tint",
  general: "Geral",
};

const STATUS_OPTIONS: Array<{ value: AppointmentStatus; label: string }> = [
  { value: "scheduled", label: "Agendada" },
  { value: "confirmed", label: "Confirmada" },
  { value: "in_progress", label: "Em curso" },
  { value: "completed", label: "Concluída" },
  { value: "no_show", label: "Não compareceu" },
];

const dateHeadingFormatter = new Intl.DateTimeFormat("pt-PT", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

const fullDateFormatter = new Intl.DateTimeFormat("pt-PT", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatHours(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}h`;
}

function formatShortDate(dateKey: string): string {
  const [year, month, day] = dateKey.split("-");
  return `${day}/${month}/${year}`;
}

function statusColor(status: AppointmentStatus): {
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

function statusLabel(status: AppointmentStatus): string {
  return STATUS_OPTIONS.find((option) => option.value === status)?.label ?? "Cancelada";
}

function badgeVariant(
  status: AppointmentStatus
): "default" | "in_progress" | "success" | "danger" | "outline" {
  if (status === "in_progress") return "in_progress";
  if (status === "completed") return "success";
  if (status === "no_show") return "danger";
  if (status === "confirmed") return "outline";
  return "default";
}

function appointmentStart(appointment: Appointment): Date {
  return appointment.startIso
    ? new Date(appointment.startIso)
    : new Date(`${appointment.date}T${appointment.startTime}:00`);
}

function appointmentDurationMs(appointment: Appointment): number {
  if (appointment.startIso && appointment.endIso) {
    const duration =
      new Date(appointment.endIso).getTime() - new Date(appointment.startIso).getTime();
    if (Number.isFinite(duration) && duration > 0) return duration;
  }
  return Math.max(1, appointment.estimatedHours || 1) * 3600000;
}

type DayLayoutSource =
  | { kind: "appointment"; id: string; start: Date; durationMs: number; appointment: Appointment }
  | { kind: "external"; id: string; start: Date; durationMs: number; externalEvent: ExternalCalendarEvent };

type PositionedDayItem = DayLayoutSource & {
  startMin: number;
  endMin: number;
  top: number;
  height: number;
  column: number;
  columns: number;
};

function layoutDayItems(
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

function SummaryCard({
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

function MonthEventChip({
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

function MonthExternalEventChip({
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

const DEFAULT_SYNC_STATUS: CalendarSyncStatusSummary = {
  configured: false,
  connected: false,
  status: "disconnected",
  selectedCalendarId: "primary",
  pendingCount: 0,
  errorCount: 0,
  conflictCount: 0,
  watchActive: false,
};

export function CalendarEngine({
  initialAppointments,
  initialExternalEvents = [],
  initialSyncStatus = DEFAULT_SYNC_STATUS,
  autoSyncNeeded = false,
  bays,
  technicians,
  customers,
  vehicles,
  initialCreate,
  canManageBays,
  canManageFinance = false,
  financeAccounts = [],
  financeCategories = [],
  appointmentIncomeById = {},
}: EngineProps) {
  const resolvedCustomers = useMemo(() => {
    if (customers && customers.length > 0) return customers;
    const map = new Map<string, string>();
    for (const v of vehicles) {
      if (v.customerId && !map.has(v.customerId)) {
        map.set(v.customerId, v.customerName ?? `Cliente (${v.label})`);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [customers, vehicles]);
  const router = useRouter();
  const [view, setView] = useState<ViewMode>("week");
  const [cursor, setCursor] = useState<Date>(() => civilToday());
  const [appointments, setAppointments] = useState<Appointment[]>(initialAppointments);
  const [externalEvents, setExternalEvents] =
    useState<ExternalCalendarEvent[]>(initialExternalEvents);
  const [syncStatus, setSyncStatus] = useState<CalendarSyncStatusSummary>(initialSyncStatus);
  const [syncing, setSyncing] = useState(false);
  const [externalModal, setExternalModal] = useState<ExternalModalState | null>(null);
  const [gcalSettingsOpen, setGcalSettingsOpen] = useState(false);
  const [incomeAppointment, setIncomeAppointment] = useState<Appointment | null>(null);
  const [incomeTotals, setIncomeTotals] = useState<Record<string, number>>(appointmentIncomeById);
  const autoSyncedRef = useRef(false);
  const [modal, setModal] = useState<ModalState | null>(
    initialCreate
      ? {
        mode: "create",
        slot: { date: civilToday(), hour: 9, minutes: 0 },
        vehicleId: initialCreate.vehicleId,
      }
      : null
  );
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [draggedKind, setDraggedKind] = useState<"appointment" | "external">("appointment");
  const [dragType, setDragType] = useState<WorkshopBay["serviceType"] | null>(null);
  const [bayModal, setBayModal] = useState<"new" | WorkshopBay | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [movePending, setMovePending] = useState(false);

  // Pesquisa & filtros estilo Google Calendar
  const [searchQuery, setSearchQuery] = useState("");
  const [filterBayId, setFilterBayId] = useState("");
  const [filterTechnicianId, setFilterTechnicianId] = useState("");
  const [filterStatus, setFilterStatus] = useState<"" | AppointmentStatus>("");
  const [filterSource, setFilterSource] = useState<"all" | "workshop" | "google">("all");
  const [nowMinutes, setNowMinutes] = useState(() => workshopMinutes(new Date()));
  const lastLiveSyncAtRef = useRef(0);
  const liveSyncInFlightRef = useRef(false);

  const [lastSynced, setLastSynced] = useState(initialAppointments);
  if (lastSynced !== initialAppointments) {
    setLastSynced(initialAppointments);
    setAppointments(initialAppointments);
  }

  const [lastSyncedExternal, setLastSyncedExternal] = useState(initialExternalEvents);
  if (lastSyncedExternal !== initialExternalEvents) {
    setLastSyncedExternal(initialExternalEvents);
    setExternalEvents(initialExternalEvents);
  }

  const [lastSyncStatus, setLastSyncStatus] = useState(initialSyncStatus);
  if (lastSyncStatus !== initialSyncStatus) {
    setLastSyncStatus(initialSyncStatus);
    setSyncStatus(initialSyncStatus);
  }

  const runLiveSync = async (silent = true) => {
    if (liveSyncInFlightRef.current) return;
    liveSyncInFlightRef.current = true;
    lastLiveSyncAtRef.current = Date.now();
    if (!silent) setSyncing(true);
    try {
      const res = await fetch("/api/calendar/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pull: true }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        appointments?: Appointment[];
        externalEvents?: ExternalCalendarEvent[];
        syncStatus?: CalendarSyncStatusSummary;
      };
      if (Array.isArray(data.appointments)) setAppointments(data.appointments);
      if (Array.isArray(data.externalEvents)) setExternalEvents(data.externalEvents);
      if (data.syncStatus) setSyncStatus(data.syncStatus);
    } catch {
      // Silencioso em background para não interromper a oficina
    } finally {
      liveSyncInFlightRef.current = false;
      if (!silent) setSyncing(false);
    }
  };

  const runGoogleSync = async (fullRescan = false, silent = false) => {
    if (syncing) return;
    setSyncing(true);
    lastLiveSyncAtRef.current = Date.now();
    try {
      const res = await syncGoogleCalendarAction(fullRescan);
      if (!res.ok) {
        if (!silent) setFeedback({ tone: "error", message: res.error });
        return;
      }
      const { report } = res;
      if (!report.ok && report.errors.length > 0 && !silent) {
        setFeedback({ tone: "error", message: report.errors[0] });
      } else if (!silent) {
        const parts: string[] = [];
        if (report.pulled > 0) parts.push(`${report.pulled} lido(s)`);
        if (report.updatedAppointments > 0)
          parts.push(`${report.updatedAppointments} atualizado(s)`);
        if (report.pushedAppointments + report.pushedExternalEvents > 0)
          parts.push(
            `${report.pushedAppointments + report.pushedExternalEvents} enviado(s)`
          );
        if (report.conflicts > 0) parts.push(`${report.conflicts} conflito(s)`);
        setFeedback({
          tone: report.conflicts > 0 ? "error" : "success",
          message:
            parts.length > 0
              ? `Google Calendar sincronizado: ${parts.join(" · ")}.`
              : "Google Calendar já está atualizado.",
        });
      }
      router.refresh();
    } catch (syncError) {
      if (!silent) {
        setFeedback({
          tone: "error",
          message:
            syncError instanceof Error
              ? syncError.message
              : "Erro ao sincronizar com Google Calendar.",
        });
      }
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    if (!autoSyncNeeded || autoSyncedRef.current) return;
    autoSyncedRef.current = true;
    void runLiveSync(true);
  }, [autoSyncNeeded]);

  // Tempo real no browser: polling incremental cada 20s + sync imediato ao voltar ao separador/janela
  useEffect(() => {
    if (!syncStatus.configured || !syncStatus.connected) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void runLiveSync(true);
      }
    }, 20_000);

    const handleWake = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastLiveSyncAtRef.current < 10_000) return;
      void runLiveSync(true);
    };

    window.addEventListener("focus", handleWake);
    document.addEventListener("visibilitychange", handleWake);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", handleWake);
      document.removeEventListener("visibilitychange", handleWake);
    };
  }, [syncStatus.configured, syncStatus.connected]);

  // Linha da hora atual ("Agora") atualizada a cada minuto
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMinutes(workshopMinutes(new Date()));
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (feedback?.tone !== "success") return;
    const timeout = window.setTimeout(() => setFeedback(null), 4000);
    return () => window.clearTimeout(timeout);
  }, [feedback]);

  const visible = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return appointments.filter((appointment) => {
      if (appointment.status === "cancelled") return false;
      if (filterSource === "google") return false;
      if (filterBayId && appointment.bayId !== filterBayId) return false;
      if (filterTechnicianId && appointment.technicianId !== filterTechnicianId) return false;
      if (filterStatus && appointment.status !== filterStatus) return false;
      if (q) {
        const haystack = [
          appointment.vehicleModel,
          appointment.vehiclePlate,
          appointment.customerName,
          appointment.bayName,
          appointment.technicianName,
          appointment.notes,
          appointment.quoteNumber,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [appointments, searchQuery, filterBayId, filterTechnicianId, filterStatus, filterSource]);

  const filteredExternalEvents = useMemo(() => {
    if (filterSource === "workshop" || filterBayId || filterTechnicianId || filterStatus) {
      return [];
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return externalEvents;
    return externalEvents.filter((event) =>
      [event.title, event.description, event.location]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [externalEvents, searchQuery, filterSource, filterBayId, filterTechnicianId, filterStatus]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || filterBayId || filterTechnicianId || filterStatus || filterSource !== "all"
  );

  const todayKey = todayWorkshopDateKey();

  const todayAppointments = useMemo(
    () =>
      visible.filter((appointment) =>
        itemCoversDay(appointment.startIso, appointment.endIso, appointment.date, todayKey)
      ),
    [visible, todayKey]
  );
  const todayHours = todayAppointments.reduce(
    (total, appointment) => total + (appointment.estimatedHours || 0),
    0
  );

  const currentWeekStart = startOfCivilWeek(civilToday());
  const currentWeekStartKey = civilDateKey(currentWeekStart);
  const currentWeekEndKey = civilDateKey(addCivilDays(currentWeekStart, 6));
  const weekAppointments = visible.filter((appointment) => {
    const span = resolveInclusiveDaySpan(
      appointment.startIso,
      appointment.endIso,
      appointment.date
    );
    return span.endKey >= currentWeekStartKey && span.startKey <= currentWeekEndKey;
  });
  const weekHours = weekAppointments.reduce(
    (total, appointment) => total + (appointment.estimatedHours || 0),
    0
  );
  const weeklyHoursPerBay = calculatePortugalWorkingHoursBetween(
    currentWeekStartKey,
    currentWeekEndKey
  );
  const weeklyCapacityHours = bays.length * weeklyHoursPerBay;
  const occupancyPercentage =
    weeklyCapacityHours > 0
      ? Math.min(100, Math.round((weekHours / weeklyCapacityHours) * 100))
      : 0;

  const moveCursor = (direction: number) => {
    if (view === "month") {
      setCursor(
        new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + direction, 1, 12))
      );
    } else if (view === "week") {
      setCursor(addCivilDays(cursor, direction * 7));
    } else if (view === "day" || view === "mapa") {
      setCursor(addCivilDays(cursor, direction));
    } else {
      setCursor(addCivilDays(cursor, direction * 30));
    }
  };

  const periodLabel = useMemo(() => {
    const year = cursor.getUTCFullYear();
    const month = cursor.getUTCMonth();
    if (view === "month") return `${MONTHS[month]} ${year}`;
    if (view === "week") {
      const start = startOfCivilWeek(cursor);
      const end = addCivilDays(start, 6);
      if (start.getUTCMonth() === end.getUTCMonth()) {
        return `${start.getUTCDate()}–${end.getUTCDate()} ${MONTHS[month].slice(0, 3)} ${year}`;
      }
      return `${start.getUTCDate()} ${MONTHS[start.getUTCMonth()].slice(0, 3)} – ${end.getUTCDate()} ${MONTHS[end.getUTCMonth()].slice(0, 3)} ${year}`;
    }
    if (view === "day" || view === "mapa") {
      return capitalize(fullDateFormatter.format(cursor));
    }
    return "Próximas marcações";
  }, [view, cursor]);

  const openCreate = (slot?: SlotInfo) => {
    setModal({ mode: "create", slot });
  };

  const openEdit = (appointment: Appointment) => {
    setModal({ mode: "edit", appointment });
  };

  const handleMove = async (appointmentId: string, newStart: Date, bayId?: string) => {
    if (movePending) return;
    const appointment = appointments.find((item) => item.id === appointmentId);
    if (!appointment) return;

    const durationMs = appointmentDurationMs(appointment);
    const newEnd = new Date(newStart.getTime() + durationMs);
    const optimistic: Appointment = {
      ...appointment,
      date: workshopDateKey(newStart),
      startTime: workshopTime(newStart),
      endTime: workshopTime(newEnd),
      startIso: newStart.toISOString(),
      endIso: newEnd.toISOString(),
      bayId: bayId ?? appointment.bayId,
      bayName: bayId
        ? bays.find((bay) => bay.id === bayId)?.name ?? appointment.bayName
        : appointment.bayName,
    };

    setMovePending(true);
    setFeedback(null);
    setAppointments((current) =>
      current.map((item) => (item.id === appointmentId ? optimistic : item))
    );

    const rollback = () =>
      setAppointments((current) =>
        current.map((item) => (item.id === appointmentId ? appointment : item))
      );

    let result: Awaited<ReturnType<typeof moveAppointmentAction>>;
    try {
      result = await moveAppointmentAction(
        appointmentId,
        newStart.toISOString(),
        newEnd.toISOString(),
        bayId
      );
    } catch (moveError) {
      rollback();
      setFeedback({
        tone: "error",
        message:
          moveError instanceof Error
            ? moveError.message
            : "Não foi possível mover a marcação.",
      });
      return;
    } finally {
      setMovePending(false);
    }

    if (!result.ok) {
      rollback();
      if (result.error === "CONFLICT" && result.conflicts?.length) {
        const detail = result.conflicts
          .slice(0, 3)
          .map((conflict) => `${conflict.label} (${conflict.resource})`)
          .join(" · ");
        setFeedback({
          tone: "error",
          message: `Movimento cancelado: conflito com ${detail}.`,
        });
      } else {
        setFeedback({
          tone: "error",
          message: result.error || "Não foi possível mover a marcação.",
        });
      }
      return;
    }

    setFeedback({
      tone: "success",
      message: result.googleSyncWarning
        ? `Marcação movida (aviso Google Calendar: ${result.googleSyncWarning}).`
        : "Marcação movida.",
    });
    router.refresh();
  };

  const handleMoveExternal = async (
    localEventId: string,
    newStart: Date,
    explicitEnd?: Date
  ) => {
    if (movePending) return;
    const ext = externalEvents.find((item) => item.id === localEventId);
    if (!ext || ext.allDay) return;

    const currentDuration = Math.max(
      30 * 60000,
      new Date(ext.endIso).getTime() - new Date(ext.startIso).getTime()
    );
    const newEnd = explicitEnd ?? new Date(newStart.getTime() + currentDuration);

    const optimistic: ExternalCalendarEvent = {
      ...ext,
      date: workshopDateKey(newStart),
      startTime: workshopTime(newStart),
      endTime: workshopTime(newEnd),
      startIso: newStart.toISOString(),
      endIso: newEnd.toISOString(),
    };

    setMovePending(true);
    setFeedback(null);
    setExternalEvents((current) =>
      current.map((item) => (item.id === localEventId ? optimistic : item))
    );

    const rollback = () =>
      setExternalEvents((current) =>
        current.map((item) => (item.id === localEventId ? ext : item))
      );

    try {
      const res = await moveExternalCalendarEventAction(
        localEventId,
        newStart.toISOString(),
        newEnd.toISOString()
      );
      if (!res.ok) {
        rollback();
        setFeedback({ tone: "error", message: res.error ?? "Erro ao mover evento." });
        return;
      }
      setFeedback({
        tone: "success",
        message: res.synced
          ? "Evento movido e sincronizado no Google Calendar."
          : "Evento movido (sincronização Google pendente).",
      });
      router.refresh();
    } catch (err) {
      rollback();
      setFeedback({
        tone: "error",
        message: err instanceof Error ? err.message : "Erro ao mover evento.",
      });
    } finally {
      setMovePending(false);
    }
  };

  const handleResizeAppointment = async (appointmentId: string, newEnd: Date) => {
    if (movePending) return;
    const appointment = appointments.find((item) => item.id === appointmentId);
    if (!appointment) return;
    const start = appointmentStart(appointment);
    if (newEnd.getTime() <= start.getTime()) return;
    const newHours =
      Math.round(Math.max(0.5, (newEnd.getTime() - start.getTime()) / 3600000) * 100) / 100;

    const optimistic: Appointment = {
      ...appointment,
      endTime: workshopTime(newEnd),
      endIso: newEnd.toISOString(),
      estimatedHours: newHours,
    };

    setMovePending(true);
    setFeedback(null);
    setAppointments((current) =>
      current.map((item) => (item.id === appointmentId ? optimistic : item))
    );
    const rollback = () =>
      setAppointments((current) =>
        current.map((item) => (item.id === appointmentId ? appointment : item))
      );

    try {
      const res = await moveAppointmentAction(
        appointmentId,
        start.toISOString(),
        newEnd.toISOString(),
        appointment.bayId
      );
      if (!res.ok) {
        rollback();
        setFeedback({
          tone: "error",
          message: res.error === "CONFLICT" ? "Duração ajustada gera conflito de recursos." : res.error || "Erro ao redimensionar.",
        });
        return;
      }
      setFeedback({ tone: "success", message: "Duração atualizada." });
      router.refresh();
    } catch {
      rollback();
    } finally {
      setMovePending(false);
    }
  };

  const startResizeDrag = (
    mouseDownEvent: React.MouseEvent,
    kind: "appointment" | "external",
    id: string,
    startMin: number,
    initialEndMin: number,
    day: Date
  ) => {
    mouseDownEvent.preventDefault();
    mouseDownEvent.stopPropagation();
    const startY = mouseDownEvent.clientY;
    const dayEndMin = DAY_END_H * 60;

    const handleMouseUp = (upEvent: MouseEvent) => {
      window.removeEventListener("mouseup", handleMouseUp);
      const deltaY = upEvent.clientY - startY;
      const deltaMins = Math.round(((deltaY / PX_PER_HOUR) * 60) / SNAP_MINUTES) * SNAP_MINUTES;
      if (deltaMins === 0) return;
      const targetEndMin = Math.min(dayEndMin, Math.max(startMin + SNAP_MINUTES, initialEndMin + deltaMins));
      const hour = Math.floor(targetEndMin / 60);
      const minute = targetEndMin % 60;
      const endIso = isoFromCivil(day, `${pad(hour)}:${pad(minute)}`);
      if (!endIso) return;
      if (kind === "appointment") {
        void handleResizeAppointment(id, new Date(endIso));
      } else {
        const ext = externalEvents.find((e) => e.id === id);
        if (ext) void handleMoveExternal(id, new Date(ext.startIso), new Date(endIso));
      }
    };

    window.addEventListener("mouseup", handleMouseUp);
  };

  const moveByDays = (appointment: Appointment, targetDay: Date) => {
    const keepTime = appointment.startIso
      ? workshopTime(new Date(appointment.startIso))
      : appointment.startTime;
    const iso = isoFromCivil(targetDay, keepTime);
    if (!iso) {
      setFeedback({ tone: "error", message: "Hora inválida." });
      return;
    }
    void handleMove(appointment.id, new Date(iso));
  };

  const moveExternalByDays = (ext: ExternalCalendarEvent, targetDay: Date) => {
    const keepTime = workshopTime(new Date(ext.startIso));
    const iso = isoFromCivil(targetDay, keepTime);
    if (!iso) return;
    void handleMoveExternal(ext.id, new Date(iso));
  };

  const handleGridDrop = (
    event: React.DragEvent<HTMLDivElement>,
    day: Date,
    bayId?: string
  ) => {
    event.preventDefault();
    const itemId = draggedId;
    const itemKind = draggedKind;
    setDraggedId(null);
    if (!itemId) return;

    const rect = event.currentTarget.getBoundingClientRect();
    const offsetY = Math.max(0, event.clientY - rect.top);
    const rawMinutes = DAY_START_H * 60 + (offsetY / PX_PER_HOUR) * 60;
    const snappedMinutes = Math.round(rawMinutes / SNAP_MINUTES) * SNAP_MINUTES;
    const clampedMinutes = Math.min(
      DAY_END_H * 60 - SNAP_MINUTES,
      Math.max(DAY_START_H * 60, snappedMinutes)
    );
    const hour = Math.floor(clampedMinutes / 60);
    const minutes = clampedMinutes % 60;
    const iso = isoFromCivil(day, `${pad(hour)}:${pad(minutes)}`);
    if (!iso) {
      setFeedback({ tone: "error", message: "Hora inválida." });
      return;
    }

    if (itemKind === "external") {
      void handleMoveExternal(itemId, new Date(iso));
      return;
    }
    const appointment = appointments.find((item) => item.id === itemId);
    if (!appointment) return;
    void handleMove(appointment.id, new Date(iso), bayId);
  };

  const weekDays = useMemo(() => {
    const start = startOfCivilWeek(cursor);
    return Array.from({ length: 7 }, (_, index) => addCivilDays(start, index));
  }, [cursor]);

  const monthDays = useMemo(() => {
    const first = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), 1, 12));
    const lead = (first.getUTCDay() + 6) % 7;
    const start = addCivilDays(first, -lead);
    return Array.from({ length: 42 }, (_, index) => addCivilDays(start, index));
  }, [cursor]);

  const hours = useMemo(() => {
    const list: number[] = [];
    for (let hour = DAY_START_H; hour < DAY_END_H; hour++) list.push(hour);
    return list;
  }, []);

  const timeSlots: Array<{ hour: number; minutes: number }> = [];
  for (let hour = DAY_START_H; hour < DAY_END_H; hour++) {
    timeSlots.push({ hour, minutes: 0 });
    timeSlots.push({ hour, minutes: 30 });
  }

  const cursorKey = civilDateKey(cursor);

  const appointmentsForDay = (day: Date) => {
    const key = civilDateKey(day);
    return visible.filter((appointment) =>
      itemCoversDay(appointment.startIso, appointment.endIso, appointment.date, key)
    );
  };

  const externalEventsForDay = (day: Date) => {
    const key = civilDateKey(day);
    return filteredExternalEvents.filter((event) =>
      itemCoversDay(event.startIso, event.endIso, event.date, key, event.allDay)
    );
  };

  const upcomingItems = useMemo(() => {
    const list: Array<
      | { kind: "appointment"; id: string; date: string; sortKey: string; appointment: Appointment }
      | { kind: "external"; id: string; date: string; sortKey: string; event: ExternalCalendarEvent }
    > = [
        ...visible
          .filter(
            (appointment) =>
              resolveInclusiveDaySpan(
                appointment.startIso,
                appointment.endIso,
                appointment.date
              ).endKey >= todayKey
          )
          .map((appointment) => ({
            kind: "appointment" as const,
            id: `appt-${appointment.id}`,
            date: appointment.date,
            sortKey: appointment.startIso ?? `${appointment.date}T${appointment.startTime}`,
            appointment,
          })),
        ...filteredExternalEvents
          .filter(
            (event) =>
              resolveInclusiveDaySpan(
                event.startIso,
                event.endIso,
                event.date,
                event.allDay
              ).endKey >= todayKey
          )
          .map((event) => ({
            kind: "external" as const,
            id: `ext-${event.id}`,
            date: event.date,
            sortKey: event.startIso,
            event,
          })),
      ];
    return list.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  }, [visible, filteredExternalEvents, todayKey]);

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-label="Resumo da agenda"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <SummaryCard
          label="Hoje"
          value={`${todayAppointments.length}`}
          detail={`${formatHours(todayHours)} planeadas`}
          icon={<CalendarDays className="h-4 w-4 text-[#d3a548]" />}
        />
        <SummaryCard
          label="Esta semana"
          value={`${weekAppointments.length}`}
          detail={`${formatHours(weekHours)} planeadas`}
          icon={<Clock className="h-4 w-4 text-[#6e93b5]" />}
        />
        <SummaryCard
          label="Equipa"
          value={`${technicians.length}`}
          detail={technicians.length === 1 ? "técnico ativo" : "técnicos ativos"}
          icon={<Users className="h-4 w-4 text-[#68a46b]" />}
        />
        <SummaryCard
          label="Ocupação semanal"
          value={`${occupancyPercentage}%`}
          detail={`${formatHours(weekHours)} de ${formatHours(weeklyCapacityHours)}`}
          icon={<Car className="h-4 w-4 text-[#d3a548]" />}
        >
          <div
            className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]"
            role="progressbar"
            aria-label="Ocupação semanal das baias"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={occupancyPercentage}
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#d3a548] to-[#f7d46d] transition-all duration-500"
              style={{ width: `${occupancyPercentage}%` }}
            />
          </div>
        </SummaryCard>
      </section>

      <GoogleSyncStrip
        status={syncStatus}
        syncing={syncing}
        canManageSettings={canManageBays}
        onSyncNow={() => void runGoogleSync(false, false)}
        onOpenSettings={() => setGcalSettingsOpen(true)}
        onOpenQuickEvent={() =>
          setExternalModal({
            mode: "create",
            defaultDate: civilDateKey(cursor),
            defaultTime: "10:00",
          })
        }
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {view !== "agenda" && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="bg-[#15191a]"
                onClick={() => setCursor(civilToday())}
              >
                <span>Hoje</span>
              </Button>
              <button
                type="button"
                onClick={() => moveCursor(-1)}
                className="cursor-pointer rounded-sm bg-[#15191a] p-2 text-[#a9adae] transition-colors hover:bg-white/10 hover:text-[#f1ede5]"
                aria-label="Período anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => moveCursor(1)}
                className="cursor-pointer rounded-sm bg-[#15191a] p-2 text-[#a9adae] transition-colors hover:bg-white/10 hover:text-[#f1ede5]"
                aria-label="Período seguinte"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </>
          )}
          <span className="ml-1 text-sm font-bold text-[#f1ede5]" aria-live="polite">
            {periodLabel}
          </span>
          {movePending && (
            <span className="text-[11px] text-[#8a9092]">a atualizar…</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center gap-1 overflow-x-auto rounded-md border border-white/[0.06] bg-[#101314] p-1 select-none"
            role="group"
            aria-label="Vista da agenda"
          >
            {(
              [
                ["month", "Mês"],
                ["week", "Semana"],
                ["day", "Dia"],
                ["mapa", "Mapa"],
                ["agenda", "Agenda"],
              ] as Array<[ViewMode, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setView(id)}
                aria-pressed={view === id}
                className={`cursor-pointer rounded-sm px-3 py-1.5 text-xs font-medium transition-all ${view === id
                  ? "border border-[#d3a548]/40 bg-[#1f1b14] text-[#f7d46d]"
                  : "text-[#a9adae] hover:text-[#f1ede5]"
                  }`}
              >
                {label}
              </button>
            ))}
          </div>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => openCreate({ date: cursor, hour: 9, minutes: 0 })}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Nova marcação</span>
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-2 rounded-lg border border-white/[0.06] bg-[#101314] p-2.5 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8a9092]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Pesquisar matrícula, cliente, evento ou notas…"
            aria-label="Pesquisar na agenda"
            className="h-8 w-full rounded-sm border border-white/[0.08] bg-[#15191a] pl-8 pr-3 text-xs text-[#f1ede5] placeholder-[#747a7c] focus:border-[#d3a548]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterBayId}
            onChange={(e) => setFilterBayId(e.target.value)}
            aria-label="Filtrar por baia"
            className="h-8 cursor-pointer rounded-sm border border-white/[0.08] bg-[#15191a] px-2 text-xs text-[#f1ede5] focus:border-[#d3a548]"
          >
            <option value="">Todas as baias</option>
            {bays.map((bay) => (
              <option key={bay.id} value={bay.id}>
                {bay.name}
              </option>
            ))}
          </select>
          <select
            value={filterTechnicianId}
            onChange={(e) => setFilterTechnicianId(e.target.value)}
            aria-label="Filtrar por técnico"
            className="h-8 cursor-pointer rounded-sm border border-white/[0.08] bg-[#15191a] px-2 text-xs text-[#f1ede5] focus:border-[#d3a548]"
          >
            <option value="">Todos os técnicos</option>
            {technicians.map((tech) => (
              <option key={tech.id} value={tech.id}>
                {tech.name}
              </option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as "" | AppointmentStatus)}
            aria-label="Filtrar por estado"
            className="h-8 cursor-pointer rounded-sm border border-white/[0.08] bg-[#15191a] px-2 text-xs text-[#f1ede5] focus:border-[#d3a548]"
          >
            <option value="">Todos os estados</option>
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <select
            value={filterSource}
            onChange={(e) => setFilterSource(e.target.value as "all" | "workshop" | "google")}
            aria-label="Filtrar por origem"
            className="h-8 cursor-pointer rounded-sm border border-white/[0.08] bg-[#15191a] px-2 text-xs text-[#f1ede5] focus:border-[#d3a548]"
          >
            <option value="all">Oficina + Google</option>
            <option value="workshop">Só Oficina</option>
            <option value="google">Só Google Calendar</option>
          </select>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setFilterBayId("");
                setFilterTechnicianId("");
                setFilterStatus("");
                setFilterSource("all");
              }}
              className="cursor-pointer rounded-sm border border-white/[0.1] px-2 py-1 text-[11px] text-[#a9adae] hover:text-[#f1ede5]"
            >
              Limpar
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.tone === "error" ? "alert" : "status"}
          aria-live="polite"
          className={`flex items-start gap-2 rounded-md border px-3.5 py-2.5 text-xs font-medium ${feedback.tone === "error"
            ? "border-[#f05a50]/40 bg-[#f05a50]/10 text-[#f78e85]"
            : "border-[#68a46b]/40 bg-[#68a46b]/10 text-[#8cc78f]"
            }`}
        >
          {feedback.tone === "error" ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span className="flex-1">{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="cursor-pointer rounded p-0.5 opacity-70 hover:opacity-100"
            aria-label="Fechar aviso"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {bays.length === 0 && (
        <div className="flex flex-col gap-3 rounded-md border border-[#d3a548]/30 bg-[#1f1b14]/60 p-4 text-xs text-[#a9adae] sm:flex-row sm:items-center">
          <div className="flex flex-1 items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#d3a548]" />
            <span>
              Ainda não há baias configuradas. Cria a primeira baia no mapa para
              poderes agendar marcações.
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setView("mapa")}
          >
            Configurar baias
          </Button>
        </div>
      )}

      {view === "month" && (
        <div className="overflow-x-auto rounded-lg border border-white/[0.06]">
          <div className="min-w-[680px]">
            <div className="grid grid-cols-7 border-b border-white/[0.06] bg-[#101314]">
              {WEEKDAYS_SHORT.map((day) => (
                <div
                  key={day}
                  className="p-2 text-center text-[11px] font-bold uppercase tracking-wider text-[#8a9092]"
                >
                  {day}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {monthDays.map((day) => {
                const dayKey = civilDateKey(day);
                const inMonth = day.getUTCMonth() === cursor.getUTCMonth();
                const isToday = dayKey === todayKey;
                const holidayName = getPortugalHolidayName(dayKey);
                const sunday = isSundayDay(dayKey);
                const saturday = !holidayName && isSaturdayDay(dayKey);
                const closedDay = Boolean(holidayName) || sunday;
                const dayAppointments = appointmentsForDay(day);
                const dayExternal = externalEventsForDay(day);
                const totalCount = dayAppointments.length + dayExternal.length;
                return (
                  <div
                    key={dayKey}
                    onClick={() => openCreate({ date: day, hour: 9, minutes: 0 })}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.preventDefault();
                      if (!draggedId) return;
                      if (draggedKind === "external") {
                        const ext = externalEvents.find((item) => item.id === draggedId);
                        if (ext) moveExternalByDays(ext, day);
                      } else {
                        const appointment = appointments.find(
                          (item) => item.id === draggedId
                        );
                        if (appointment) moveByDays(appointment, day);
                      }
                      setDraggedId(null);
                    }}
                    aria-label={`${formatShortDate(dayKey)}${holidayName ? `, Feriado: ${holidayName}` : sunday ? ", Encerrado (Domingo)" : saturday ? ", Sábado (09:00-13:00)" : ""}, ${totalCount} eventos`}
                    className={`min-h-[100px] cursor-pointer border-b border-r border-white/[0.04] p-1 transition-colors hover:bg-white/[0.02] sm:min-h-[110px] ${inMonth ? "" : "opacity-40"
                      } ${isToday ? "bg-[#1f1b14]/40" : holidayName ? "bg-[#f05a50]/[0.05]" : closedDay ? "bg-white/[0.015]" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`inline-block rounded-full px-1.5 py-0.5 font-mono text-[11px] font-bold ${isToday
                          ? "bg-[#d3a548] text-[#050606]"
                          : holidayName
                            ? "text-[#f78e85]"
                            : sunday
                              ? "text-[#6b7072]"
                              : "text-[#a9adae]"
                          }`}
                      >
                        {day.getUTCDate()}
                      </span>
                      {holidayName ? (
                        <span
                          className="truncate rounded bg-[#f05a50]/15 px-1 py-0.5 text-[9px] font-semibold text-[#f78e85]"
                          title={`Feriado em Portugal: ${holidayName}`}
                        >
                          {holidayName}
                        </span>
                      ) : sunday ? (
                        <span
                          className="truncate rounded bg-white/[0.05] px-1 py-0.5 text-[9px] font-medium text-[#8a9092]"
                          title="Domingo — dia de descanso (encerrado)"
                        >
                          Encerrado
                        </span>
                      ) : saturday ? (
                        <span
                          className="truncate rounded bg-[#d3a548]/10 px-1 py-0.5 font-mono text-[9px] font-medium text-[#d3a548]"
                          title="Sábado: horário 09:00–13:00 (4h)"
                        >
                          09–13h
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-1 flex flex-col gap-0.5">
                      {dayAppointments.slice(0, 3).map((appointment) => (
                        <MonthEventChip
                          key={appointment.id}
                          appointment={appointment}
                          onOpen={openEdit}
                          onDragStart={(item, event) => {
                            setDraggedKind("appointment");
                            setDraggedId(item.id);
                            event.dataTransfer.setData("text/plain", item.id);
                            event.dataTransfer.effectAllowed = "move";
                          }}
                          onDragEnd={() => setDraggedId(null)}
                        />
                      ))}
                      {dayExternal
                        .slice(0, Math.max(0, 3 - dayAppointments.length))
                        .map((ext) => (
                          <MonthExternalEventChip
                            key={ext.id}
                            event={ext}
                            onOpen={(item) => setExternalModal({ mode: "edit", event: item })}
                            onDragStart={(item, dragEvent) => {
                              setDraggedKind("external");
                              setDraggedId(item.id);
                              dragEvent.dataTransfer.setData("text/plain", item.id);
                              dragEvent.dataTransfer.effectAllowed = "move";
                            }}
                            onDragEnd={() => setDraggedId(null)}
                          />
                        ))}
                      {totalCount > 3 && (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setCursor(day);
                            setView("day");
                          }}
                          className="cursor-pointer px-1 text-left text-[10px] text-[#8a9092] hover:text-[#f1ede5]"
                        >
                          +{totalCount - 3} mais
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {view === "day" && externalEventsForDay(cursor).length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#6e93b5]/40 bg-[#6e93b5]/10 px-3.5 py-2 text-xs">
          <span className="flex items-center gap-1.5 font-semibold text-[#9fc0dd]">
            <CalendarIcon className="h-3.5 w-3.5" />
            Google Calendar hoje:
          </span>
          {externalEventsForDay(cursor).map((ext) => (
            <button
              key={ext.id}
              type="button"
              onClick={() => setExternalModal({ mode: "edit", event: ext })}
              className="cursor-pointer rounded border border-[#6e93b5]/40 bg-[#101314] px-2.5 py-1 text-[11px] text-[#f1ede5] hover:border-[#d3a548]/50"
            >
              <span className="mr-1.5 font-mono font-bold text-[#9fc0dd]">
                {ext.allDay ? "Dia" : `${ext.startTime}–${ext.endTime}`}
              </span>
              {ext.title}
            </button>
          ))}
        </div>
      )}

      {(view === "week" || (view === "day" && bays.length > 0)) && (
        <div className="overflow-x-auto rounded-lg border border-white/[0.06]">
          <div className={view === "week" ? "min-w-[900px]" : "min-w-[640px]"}>
            <div
              className="grid border-b border-white/[0.06] bg-[#101314]"
              style={{
                gridTemplateColumns: `60px repeat(${view === "week" ? 7 : Math.max(1, bays.length)
                  }, 1fr)`,
              }}
            >
              <div />
              {(view === "week" ? weekDays : bays).map((column, index) => {
                const day = view === "week" ? (column as Date) : cursor;
                const bay = view === "day" ? (column as WorkshopBay) : undefined;
                const dayKey = civilDateKey(day);
                const isToday = dayKey === todayKey;
                const holidayName = getPortugalHolidayName(dayKey);
                const sunday = isSundayDay(dayKey);
                const saturday = !holidayName && isSaturdayDay(dayKey);
                return (
                  <div
                    key={bay?.id ?? index}
                    className={`border-l border-white/[0.04] p-2 text-center ${
                      isToday
                        ? "bg-[#1f1b14]/40"
                        : holidayName && view === "week"
                          ? "bg-[#f05a50]/[0.06]"
                          : sunday && view === "week"
                            ? "bg-white/[0.015]"
                            : ""
                    }`}
                  >
                    {view === "week" ? (
                      <>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#8a9092]">
                          {WEEKDAYS_SHORT[(day.getUTCDay() + 6) % 7]}
                        </div>
                        <div
                          className={`font-mono text-sm font-bold ${
                            isToday
                              ? "text-[#f7d46d]"
                              : holidayName
                                ? "text-[#f78e85]"
                                : sunday
                                  ? "text-[#6b7072]"
                                  : "text-[#f1ede5]"
                          }`}
                        >
                          {day.getUTCDate()}
                        </div>
                        {holidayName ? (
                          <div
                            className="mt-0.5 truncate rounded bg-[#f05a50]/15 px-1 py-0.5 text-[9px] font-semibold text-[#f78e85]"
                            title={`Feriado em Portugal: ${holidayName}`}
                          >
                            {holidayName}
                          </div>
                        ) : sunday ? (
                          <div
                            className="mt-0.5 truncate rounded bg-white/[0.05] px-1 py-0.5 text-[9px] font-medium text-[#8a9092]"
                            title="Domingo — dia de descanso (encerrado)"
                          >
                            Encerrado
                          </div>
                        ) : saturday ? (
                          <div
                            className="mt-0.5 truncate rounded bg-[#d3a548]/10 px-1 py-0.5 font-mono text-[9px] font-medium text-[#d3a548]"
                            title="Sábado: horário 09:00–13:00 (4h)"
                          >
                            09:00–13:00
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <>
                        <div className="truncate text-xs font-bold text-[#f1ede5]">
                          {bay?.name ?? "—"}
                        </div>
                        <div className="text-[10px] uppercase tracking-wider text-[#8a9092]">
                          {bay ? SERVICE_LABEL[bay.serviceType] : ""}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            {view === "week" && weekDays.some((d) => externalEventsForDay(d).some((e) => e.allDay)) && (
              <div
                className="grid border-b border-white/[0.06] bg-[#0b0d0e]"
                style={{ gridTemplateColumns: "60px repeat(7, 1fr)" }}
              >
                <div className="flex items-center justify-end border-r border-white/[0.04] pr-1.5 text-[10px] text-[#8a9092]">
                  Dia
                </div>
                {weekDays.map((day) => {
                  const allDayList = externalEventsForDay(day).filter((e) => e.allDay);
                  return (
                    <div
                      key={civilDateKey(day)}
                      className="flex flex-col gap-0.5 border-l border-white/[0.04] p-1"
                    >
                      {allDayList.map((ext) => {
                        const hex = getGoogleColorHex(ext.colorId);
                        return (
                          <button
                            key={ext.id}
                            type="button"
                            onClick={() => setExternalModal({ mode: "edit", event: ext })}
                            className="cursor-pointer truncate rounded border border-dashed border-[#6e93b5]/60 bg-[#6e93b5]/20 px-1.5 py-0.5 text-left text-[10px] font-semibold text-[#b7d3eb] hover:brightness-125"
                            style={hex ? { borderLeftWidth: 3, borderLeftStyle: "solid", borderLeftColor: hex } : undefined}
                          >
                            {ext.title}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}

            <div
              className="relative grid"
              style={{
                gridTemplateColumns: `60px repeat(${view === "week" ? 7 : Math.max(1, bays.length)
                  }, 1fr)`,
              }}
            >
              <div className="border-r border-white/[0.04]">
                {hours.map((hour) => (
                  <div key={hour} className="relative" style={{ height: PX_PER_HOUR }}>
                    <span className="absolute -top-1.5 right-1 font-mono text-[10px] text-[#8a9092]">
                      {pad(hour)}:00
                    </span>
                  </div>
                ))}
              </div>

              {(view === "week" ? weekDays : bays).map((column, columnIndex) => {
                const day = view === "week" ? (column as Date) : cursor;
                const bay = view === "day" ? (column as WorkshopBay) : undefined;
                const dayAppointments =
                  view === "week"
                    ? appointmentsForDay(day)
                    : visible.filter(
                      (appointment) =>
                        (appointment.bayId === bay?.id || (!appointment.bayId && columnIndex === 0)) &&
                        itemCoversDay(
                          appointment.startIso,
                          appointment.endIso,
                          appointment.date,
                          cursorKey
                        )
                    );
                const dayExternal =
                  view === "week"
                    ? externalEventsForDay(day).filter((e) => !e.allDay)
                    : [];
                const positioned = layoutDayItems(
                  dayAppointments,
                  dayExternal,
                  civilDateKey(day)
                );
                const isToday = civilDateKey(day) === todayKey;
                const nowLineTop =
                  isToday && nowMinutes >= DAY_START_H * 60 && nowMinutes <= DAY_END_H * 60
                    ? ((nowMinutes - DAY_START_H * 60) / 60) * PX_PER_HOUR
                    : null;

                return (
                  <div
                    key={bay?.id ?? columnIndex}
                    className={`relative border-r border-white/[0.04] ${isToday ? "bg-[#d3a548]/[0.02]" : ""
                      }`}
                    onDragEnter={(event) => event.preventDefault()}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => handleGridDrop(event, day, bay?.id)}
                  >
                    {timeSlots.map(({ hour, minutes }) => (
                      <button
                        type="button"
                        key={`${hour}-${minutes}`}
                        onClick={() =>
                          openCreate({
                            date: day,
                            hour,
                            minutes,
                            bayId: bay?.id,
                          })
                        }
                        aria-label={`Criar marcação em ${formatShortDate(
                          civilDateKey(day)
                        )} às ${pad(hour)}:${pad(minutes)}`}
                        className="block w-full cursor-pointer border-b border-white/[0.03] hover:bg-white/[0.03]"
                        style={{ height: PX_PER_HOUR / 2 }}
                      />
                    ))}

                    {nowLineTop !== null && (
                      <div
                        className="pointer-events-none absolute right-0 left-0 z-10 flex items-center"
                        style={{ top: nowLineTop }}
                        aria-hidden="true"
                      >
                        <span className="-ml-1 h-2 w-2 rounded-full bg-[#f05a50]" />
                        <span className="h-[1.5px] flex-1 bg-[#f05a50]/80" />
                      </div>
                    )}

                    {positioned.map((item) => {
                      const width = 100 / item.columns;
                      if (item.kind === "external") {
                        const ext = item.externalEvent;
                        const googleHex = getGoogleColorHex(ext.colorId);
                        return (
                          <div
                            key={`ext-${ext.id}`}
                            draggable={!ext.allDay}
                            onDragStart={(event) => {
                              setDraggedKind("external");
                              setDraggedId(ext.id);
                              event.dataTransfer.setData("text/plain", ext.id);
                              event.dataTransfer.effectAllowed = "move";
                            }}
                            onDragEnd={() => setDraggedId(null)}
                            onClick={(event) => {
                              event.stopPropagation();
                              setExternalModal({ mode: "edit", event: ext });
                            }}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                setExternalModal({ mode: "edit", event: ext });
                              }
                            }}
                            className="group absolute cursor-pointer overflow-hidden rounded-sm border border-dashed border-[#6e93b5]/60 bg-[#6e93b5]/15 px-1.5 py-1 text-left text-[#b7d3eb] transition-all hover:brightness-125"
                            style={{
                              top: item.top,
                              height: item.height,
                              minHeight: 24,
                              left: `calc(${item.column * width}% + 2px)`,
                              width: `calc(${width}% - 4px)`,
                              ...(googleHex
                                ? {
                                    borderLeftWidth: 3,
                                    borderLeftStyle: "solid",
                                    borderLeftColor: googleHex,
                                  }
                                : {}),
                            }}
                            title={`Google Calendar · ${ext.allDay ? "Dia inteiro" : `${ext.startTime}–${ext.endTime}`} · ${ext.title}`}
                          >
                            <span className="flex items-center gap-1 font-mono text-[10px] font-bold leading-tight">
                              <span className="rounded bg-[#6e93b5]/30 px-1 text-[9px] uppercase">
                                G
                              </span>
                              {ext.allDay ? "Dia inteiro" : `${ext.startTime}–${ext.endTime}`}
                              {ext.recurrenceRule && <Repeat className="h-2.5 w-2.5" />}
                              {ext.meetLink && <Video className="h-2.5 w-2.5 text-[#8cc78f]" />}
                            </span>
                            <span className="block truncate text-[11px] font-semibold leading-tight">
                              {ext.title}
                            </span>
                            {item.height > 48 && ext.location && (
                              <span className="block truncate text-[10px] leading-tight opacity-80">
                                {ext.location}
                              </span>
                            )}
                            {!ext.allDay && (
                              <span
                                onMouseDown={(e) =>
                                  startResizeDrag(
                                    e,
                                    "external",
                                    ext.id,
                                    item.startMin,
                                    item.endMin,
                                    day
                                  )
                                }
                                title="Arrastar para ajustar duração"
                                className="absolute right-0 bottom-0 left-0 h-1.5 cursor-ns-resize opacity-0 transition-opacity group-hover:bg-white/30 group-hover:opacity-100"
                              />
                            )}
                          </div>
                        );
                      }

                      const { appointment, top, height, column } = item;
                      const color = statusColor(appointment.status);
                      const googleHex = getGoogleColorHex(appointment.colorId);
                      return (
                        <div
                          key={appointment.id}
                          draggable
                          onDragStart={(event) => {
                            setDraggedKind("appointment");
                            setDraggedId(appointment.id);
                            event.dataTransfer.setData("text/plain", appointment.id);
                            event.dataTransfer.effectAllowed = "move";
                          }}
                          onDragEnd={() => setDraggedId(null)}
                          onClick={(event) => {
                            event.stopPropagation();
                            openEdit(appointment);
                          }}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              openEdit(appointment);
                            }
                          }}
                          className={`group absolute cursor-pointer overflow-hidden rounded-sm border px-1.5 py-1 text-left transition-all hover:brightness-125 ${color.bg} ${color.border} ${color.text}`}
                          style={{
                            top,
                            height,
                            minHeight: 24,
                            left: `calc(${column * width}% + 2px)`,
                            width: `calc(${width}% - 4px)`,
                            ...(googleHex
                              ? { borderLeftWidth: 3, borderLeftColor: googleHex }
                              : {}),
                          }}
                          title={`${appointment.startTime}–${appointment.endTime} · ${appointment.vehicleModel ? `${appointment.vehicleModel} (${appointment.vehiclePlate})` : appointment.serviceTitle} · ${appointment.customerName} · ${appointment.bayName}`}
                        >
                          <span className="flex items-center gap-1 font-mono text-[10px] font-bold leading-tight">
                            {appointment.startTime}–{appointment.endTime}
                            {appointment.recurrenceRule && <Repeat className="h-2.5 w-2.5" />}
                            {appointment.meetLink && <Video className="h-2.5 w-2.5 text-[#8cc78f]" />}
                          </span>
                          <span className="block truncate text-[11px] font-semibold leading-tight">
                            {appointment.vehicleModel || appointment.serviceTitle}
                          </span>
                          {height > 48 && (
                            <span className="block truncate text-[10px] leading-tight opacity-80">
                              {appointment.customerName}
                            </span>
                          )}
                          {height > 64 && (
                            <span className="block truncate text-[10px] leading-tight opacity-70">
                              {appointment.bayName}
                            </span>
                          )}
                          <span
                            onMouseDown={(e) =>
                              startResizeDrag(
                                e,
                                "appointment",
                                appointment.id,
                                item.startMin,
                                item.endMin,
                                day
                              )
                            }
                            title="Arrastar para ajustar duração"
                            className="absolute right-0 bottom-0 left-0 h-1.5 cursor-ns-resize opacity-0 transition-opacity group-hover:bg-white/30 group-hover:opacity-100"
                          />
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {view === "mapa" && (
        <WorkshopMap
          date={cursor}
          appointments={visible}
          bays={bays}
          technicians={technicians}
          vehicles={vehicles}
          draggedId={draggedId}
          setDraggedId={setDraggedId}
          dragType={dragType}
          setDragType={setDragType}
          bayModal={bayModal}
          setBayModal={setBayModal}
          canManageBays={canManageBays}
          onOpenEditAppointment={openEdit}
          onRefresh={() => router.refresh()}
        />
      )}

      {view === "agenda" && (
        <div className="flex flex-col gap-3">
          {upcomingItems.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-white/[0.06] bg-[#101314] p-10 text-center">
              <CalendarDays className="h-8 w-8 text-[#5a6062]" />
              <div className="flex flex-col gap-1">
                <span className="text-sm font-semibold text-[#f1ede5]">
                  Sem marcações futuras
                </span>
                <span className="text-xs text-[#8a9092]">
                  Cria a próxima marcação para começar a preencher a agenda.
                </span>
              </div>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => openCreate({ date: civilToday(), hour: 9, minutes: 0 })}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nova marcação</span>
              </Button>
            </div>
          ) : (
            (() => {
              let lastDate = "";
              return upcomingItems.map((item) => {
                const showDate = item.date !== lastDate;
                lastDate = item.date;
                if (item.kind === "external") {
                  const ext = item.event;
                  return (
                    <React.Fragment key={item.id}>
                      {showDate && (
                        <span className="mt-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#d3a548]">
                          <CalendarDays className="h-3.5 w-3.5" />
                          {capitalize(dateHeadingFormatter.format(civilDateFromKey(item.date)))}
                          <span className="font-mono text-[10px] font-medium text-[#8a9092]">
                            {formatShortDate(item.date)}
                          </span>
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setExternalModal({ mode: "edit", event: ext })}
                        className="flex w-full cursor-pointer flex-col gap-3 rounded-md border border-dashed border-[#6e93b5]/50 bg-[#101314] p-3.5 text-left transition-all hover:border-[#6e93b5] sm:flex-row sm:items-center"
                      >
                        <span className="flex shrink-0 items-center gap-2 sm:w-32">
                          <span className="font-mono text-xs font-bold text-[#9fc0dd]">
                            {ext.allDay ? "Dia inteiro" : ext.startTime}
                          </span>
                          {!ext.allDay && (
                            <span className="text-[11px] text-[#8a9092]">→ {ext.endTime}</span>
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-semibold text-[#f1ede5]">
                              {ext.title}
                            </span>
                            <span className="rounded border border-[#6e93b5]/40 bg-[#6e93b5]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#9fc0dd]">
                              Google Calendar
                            </span>
                          </span>
                          {(ext.location || ext.description) && (
                            <span className="mt-0.5 block truncate text-xs text-[#a9adae]">
                              {[ext.location, ext.description].filter(Boolean).join(" · ")}
                            </span>
                          )}
                        </span>
                        <span className="shrink-0 text-[11px] font-medium text-[#d3a548]">
                          Editar / Converter
                        </span>
                      </button>
                    </React.Fragment>
                  );
                }

                const { appointment } = item;
                return (
                  <React.Fragment key={item.id}>
                    {showDate && (
                      <span className="mt-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#d3a548]">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {capitalize(dateHeadingFormatter.format(civilDateFromKey(appointment.date)))}
                        <span className="font-mono text-[10px] font-medium text-[#8a9092]">
                          {formatShortDate(appointment.date)}
                        </span>
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(appointment)}
                      className="flex w-full cursor-pointer flex-col gap-3 rounded-md border border-white/[0.06] bg-[#101314] p-3.5 text-left transition-all hover:border-[#d3a548]/40 sm:flex-row sm:items-center"
                    >
                      <span className="flex shrink-0 items-center gap-2 sm:w-32">
                        <span className="font-mono text-xs font-bold text-[#f7d46d]">
                          {appointment.startTime}
                        </span>
                        <span className="text-[11px] text-[#8a9092]">
                          → {appointment.endTime}
                        </span>
                        <span
                          className={`h-2 w-2 rounded-full ${statusColor(appointment.status).dot}`}
                          aria-hidden="true"
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-semibold text-[#f1ede5]">
                            {appointment.vehicleModel || appointment.serviceTitle}
                          </span>
                          {appointment.vehiclePlate && (
                            <span className="rounded border border-white/20 bg-[#080a0b] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#f1ede5]">
                              {appointment.vehiclePlate}
                            </span>
                          )}
                          {appointment.googleSync?.syncStatus === "synced" && (
                            <span className="rounded border border-[#68a46b]/40 bg-[#68a46b]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#8cc78f]">
                              Google
                            </span>
                          )}
                          {appointment.googleSync?.syncStatus === "conflict" && (
                            <span className="rounded border border-[#f05a50]/40 bg-[#f05a50]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#f78e85]">
                              Conflito Google
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-[#a9adae]">
                          {appointment.customerName} · {appointment.bayName} ·{" "}
                          {appointment.technicianName}
                        </span>
                      </span>
                      <Badge
                        variant={badgeVariant(appointment.status)}
                        className="shrink-0 self-start text-[11px] sm:self-center"
                      >
                        {statusLabel(appointment.status)}
                      </Badge>
                    </button>
                  </React.Fragment>
                );
              });
            })()
          )}
        </div>
      )}

      {incomeAppointment && (
        <AppointmentIncomeModal
          appointment={incomeAppointment}
          accounts={financeAccounts}
          categories={financeCategories}
          onClose={() => setIncomeAppointment(null)}
          onSaved={(amount) => {
            const apptId = incomeAppointment.id;
            setIncomeTotals((prev) => ({
              ...prev,
              [apptId]: (prev[apptId] ?? 0) + amount,
            }));
            setIncomeAppointment(null);
            setFeedback({
              tone: "success",
              message: `Entrada de ${formatCurrency(amount)} registada em Finanças.`,
            });
            router.refresh();
          }}
        />
      )}

      {modal && (
        <AppointmentModal
          mode={modal.mode}
          appointment={modal.appointment}
          slot={modal.slot}
          initialVehicleId={modal.vehicleId}
          convertingExternalEvent={modal.convertingExternalEvent}
          calendarName={syncStatus.selectedCalendarName}
          bays={bays}
          technicians={technicians}
          customers={resolvedCustomers}
          vehicles={vehicles}
          canManageFinance={canManageFinance}
          recordedIncome={modal.appointment ? incomeTotals[modal.appointment.id] : undefined}
          onRegisterIncome={(appt) => {
            setModal(null);
            setIncomeAppointment(appt);
          }}
          onClose={() => setModal(null)}
          onSwitchToGoogleEvent={(targetDate, targetTime) => {
            setModal(null);
            setExternalModal({
              mode: "create",
              defaultDate: targetDate,
              defaultTime: targetTime,
            });
          }}
          onSaved={(deleted, warning) => {
            const wasEdit = modal.mode === "edit";
            const wasConvert = Boolean(modal.convertingExternalEvent);
            setModal(null);
            if (deleted) {
              setAppointments((current) =>
                current.filter((appointment) => appointment.id !== deleted)
              );
              setFeedback({
                tone: "success",
                message: warning
                  ? `Marcação cancelada (aviso Google: ${warning}).`
                  : "Marcação cancelada.",
              });
            } else {
              const baseMsg = wasConvert
                ? "Evento convertido em marcação de oficina."
                : wasEdit
                  ? "Marcação atualizada."
                  : "Marcação criada.";
              setFeedback({
                tone: "success",
                message: warning ? `${baseMsg} (Aviso Google: ${warning})` : baseMsg,
              });
            }
            router.refresh();
          }}
        />
      )}

      {externalModal && (
        <ExternalEventModal
          mode={externalModal.mode}
          event={externalModal.event}
          defaultDate={externalModal.defaultDate}
          defaultTime={externalModal.defaultTime}
          calendarName={syncStatus.selectedCalendarName}
          customers={resolvedCustomers}
          vehicles={vehicles}
          onClose={() => setExternalModal(null)}
          onSwitchToAppointment={() => {
            const targetDate = externalModal.defaultDate ?? todayWorkshopDateKey();
            const [hourStr, minStr] = (externalModal.defaultTime ?? "09:00").split(":");
            setExternalModal(null);
            setModal({
              mode: "create",
              slot: {
                date: civilDateFromKey(targetDate),
                hour: Number(hourStr) || 9,
                minutes: Number(minStr) || 0,
              },
            });
          }}
          onSaved={(message) => {
            setExternalModal(null);
            setFeedback({ tone: "success", message });
            router.refresh();
          }}
          onConvertToAppointment={(ext) => {
            setExternalModal(null);
            const [hourStr, minStr] = (ext.allDay ? "09:00" : ext.startTime).split(":");
            setModal({
              mode: "create",
              convertingExternalEvent: ext,
              slot: {
                date: civilDateFromKey(ext.date),
                hour: Number(hourStr) || 9,
                minutes: Number(minStr) || 0,
              },
            });
          }}
        />
      )}

      {gcalSettingsOpen && (
        <GoogleCalendarSettingsModal
          status={syncStatus}
          onClose={() => setGcalSettingsOpen(false)}
          onSelected={() => {
            setGcalSettingsOpen(false);
            setFeedback({
              tone: "success",
              message: "Calendário Google atualizado e sincronizado.",
            });
            router.refresh();
          }}
          onFullResync={() => void runGoogleSync(true, false)}
        />
      )}

      <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#8a9092]">
        {STATUS_OPTIONS.map((status) => {
          const color = statusColor(status.value);
          return (
            <span key={status.value} className="flex items-center gap-1.5">
              <span
                className={`h-2.5 w-2.5 rounded-full border ${color.bg} ${color.border}`}
              />
              {status.label}
            </span>
          );
        })}
        <span className="flex items-center gap-1.5">
          <CalendarDays className="h-3 w-3" />
          Clica num espaço vazio para criar · arrasta para mover
        </span>
        <button
          type="button"
          onClick={() => setView("agenda")}
          className="ml-auto flex cursor-pointer items-center gap-1.5 hover:text-[#f1ede5]"
        >
          <List className="h-3 w-3" />
          Ver em lista
        </button>
      </div>
    </div>
  );
}

interface ModalProps {
  mode: "create" | "edit";
  appointment?: Appointment;
  slot?: SlotInfo;
  initialVehicleId?: string;
  convertingExternalEvent?: ExternalCalendarEvent;
  calendarName?: string;
  bays: WorkshopBay[];
  technicians: { id: string; name: string }[];
  customers: { id: string; name: string }[];
  vehicles: { id: string; label: string; customerId: string | null }[];
  canManageFinance?: boolean;
  recordedIncome?: number;
  onRegisterIncome?: (appointment: Appointment) => void;
  onClose: () => void;
  onSwitchToGoogleEvent?: (date: string, time: string) => void;
  onSaved: (deletedId?: string, googleSyncWarning?: string) => void;
}

function AppointmentModal({
  mode,
  appointment,
  slot,
  initialVehicleId,
  convertingExternalEvent,
  calendarName,
  bays,
  technicians,
  customers,
  vehicles,
  canManageFinance = false,
  recordedIncome,
  onRegisterIncome,
  onClose,
  onSwitchToGoogleEvent,
  onSaved,
}: ModalProps) {
  const todayKey = todayWorkshopDateKey();
  const initVehicle =
    appointment?.vehicleId ?? initialVehicleId ?? vehicles[0]?.id ?? "";
  const initDate =
    appointment?.date ??
    convertingExternalEvent?.date ??
    (slot ? civilDateKey(slot.date) : todayKey);
  const initHour = appointment?.startTime
    ? appointment.startTime.slice(0, 5)
    : convertingExternalEvent && !convertingExternalEvent.allDay
      ? convertingExternalEvent.startTime
      : slot
        ? `${pad(slot.hour)}:${pad(slot.minutes ?? 0)}`
        : "09:00";

  const initEndBounds = (() => {
    if (appointment?.endIso) {
      const endD = new Date(appointment.endIso);
      if (!Number.isNaN(endD.getTime())) {
        return { date: workshopDateKey(endD), time: workshopTime(endD) };
      }
    }
    if (appointment?.endTime) {
      return { date: initDate, time: appointment.endTime.slice(0, 5) };
    }
    if (convertingExternalEvent && !convertingExternalEvent.allDay) {
      const endD = new Date(convertingExternalEvent.endIso);
      if (!Number.isNaN(endD.getTime())) {
        return { date: workshopDateKey(endD), time: workshopTime(endD) };
      }
    }
    const startIso = workshopIsoFromWallTime(initDate, initHour);
    const hours = appointment?.estimatedHours ?? 2;
    if (startIso) {
      const endD = new Date(new Date(startIso).getTime() + hours * 3600_000);
      return { date: workshopDateKey(endD), time: workshopTime(endD) };
    }
    return { date: initDate, time: "11:00" };
  })();

  const initNotes =
    appointment?.notes ??
    appointment?.serviceTitle ??
    (convertingExternalEvent
      ? [convertingExternalEvent.title, convertingExternalEvent.description]
        .filter(Boolean)
        .join(" — ")
      : "");
  const initBay = appointment?.bayId ?? slot?.bayId ?? bays[0]?.id ?? "";
  const initialVehicle = vehicles.find((vehicle) => vehicle.id === initVehicle);

  const [vehicleId, setVehicleId] = useState(initVehicle);
  const [customerId, setCustomerId] = useState(
    appointment?.customerId ?? initialVehicle?.customerId ?? ""
  );
  const [selectedJob, setSelectedJob] = useState(() =>
    WORKSHOP_JOB_OPTIONS.find((job) =>
      (appointment?.notes ?? appointment?.serviceTitle ?? "").startsWith(job)
    ) ?? ""
  );
  const filteredVehicles = customerId
    ? vehicles.filter((vehicle) => vehicle.customerId === customerId)
    : vehicles;
  const [bayId, setBayId] = useState(initBay);
  const [technicianId, setTechnicianId] = useState(
    appointment ? appointment.technicianId ?? "" : technicians[0]?.id ?? ""
  );
  const [date, setDate] = useState(initDate);
  const [endDate, setEndDate] = useState(
    initEndBounds.date < initDate ? initDate : initEndBounds.date
  );
  const [startTime, setStartTime] = useState(initHour);
  const [endTime, setEndTime] = useState(initEndBounds.time);
  const [allDay, setAllDay] = useState(Boolean(convertingExternalEvent?.allDay));
  const [status, setStatus] = useState<AppointmentStatus>(
    appointment?.status ?? "scheduled"
  );
  const [notes, setNotes] = useState(initNotes);
  const [error, setError] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [retryingSync, setRetryingSync] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [richFields, setRichFields] = useState<GoogleEventRichFields>(() => {
    const source = appointment ?? convertingExternalEvent;
    return {
      location: source?.location ?? "",
      colorId: source?.colorId ?? "",
      recurrenceRule: source?.recurrenceRule ?? "",
      attendees: source?.attendees ?? [],
      reminders: source?.reminders ?? null,
      transparency: source?.transparency ?? "opaque",
      visibility: source?.visibility ?? "default",
      createMeetRoom: Boolean(source?.createMeetRoom),
    };
  });

  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const node = dialogRef.current;
    if (!node) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const focusableSelector =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const getFocusable = () =>
      Array.from(node.querySelectorAll<HTMLElement>(focusableSelector)).filter(
        (element) => element.offsetParent !== null
      );

    const firstFocusable =
      node.querySelector<HTMLElement>("select, input, textarea") ?? getFocusable()[0];
    window.setTimeout(() => firstFocusable?.focus(), 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = getFocusable();
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    node.addEventListener("keydown", handleKeyDown);
    return () => {
      node.removeEventListener("keydown", handleKeyDown);
      previouslyFocused?.focus();
    };
  }, []);

  const selectedVehicle = vehicles.find((vehicle) => vehicle.id === vehicleId);
  const selectedVehicleHasOwner = Boolean(selectedVehicle?.customerId);
  const vehicleOptional =
    isVehicleOptionalJob(selectedJob) || isVehicleOptionalJob(notes);
  const statusOptions =
    appointment?.status === "cancelled"
      ? [{ value: "cancelled" as AppointmentStatus, label: "Cancelada" }, ...STATUS_OPTIONS]
      : STATUS_OPTIONS;

  const resolveScheduleRange = (): {
    startIso: string;
    endIso: string;
    hours: number;
    summary: WorkingDaySpanSummary;
  } | null => {
    if (!date || !parseDateKey(date) || !endDate || !parseDateKey(endDate)) return null;
    const safeEndDate = endDate >= date ? endDate : date;
    const startIso = allDay
      ? workshopIsoFromWallTime(date, "00:00")
      : parseTime(startTime)
        ? workshopIsoFromWallTime(date, startTime)
        : null;
    const endIso = allDay
      ? workshopIsoFromWallTime(
          civilDateKey(addCivilDays(civilDateFromKey(safeEndDate), 1)),
          "00:00"
        )
      : parseTime(endTime)
        ? workshopIsoFromWallTime(safeEndDate, endTime)
        : null;
    if (!startIso || !endIso) return null;
    if (new Date(endIso).getTime() <= new Date(startIso).getTime()) return null;
    const { hours, summary } = calculatePortugalWorkHours({
      startDateKey: date,
      endDateKey: safeEndDate,
      startIso,
      endIso,
      allDay,
    });
    return { startIso, endIso, hours, summary };
  };

  const computedRange = resolveScheduleRange();

  const validate = (): string | null => {
    if (!customerId) return "Seleciona um cliente.";
    if (!vehicleOptional) {
      if (vehicles.length === 0) return "Não há viaturas disponíveis para agendar.";
      if (!vehicleId) return "Seleciona uma viatura.";
      if (!selectedVehicleHasOwner) {
        return "A viatura selecionada não tem proprietário associado.";
      }
    } else if (vehicleId && !selectedVehicleHasOwner) {
      return "A viatura selecionada não tem proprietário associado.";
    }
    if (!vehicleOptional) {
      if (bays.length === 0) return "Cria uma baia antes de agendar uma marcação.";
      if (!bayId) return "Seleciona uma baia.";
    }
    if (!date || !parseDateKey(date) || !endDate || !parseDateKey(endDate)) {
      return "Data de início ou fim inválida.";
    }
    if (!allDay && (!parseTime(startTime) || !parseTime(endTime))) {
      return "Hora de início ou fim inválida.";
    }
    const rawSpanHours = computedRange
      ? (new Date(computedRange.endIso).getTime() - new Date(computedRange.startIso).getTime()) /
        3_600_000
      : 0;
    if (!computedRange || rawSpanHours < 0.5) {
      return "A data/hora de fim deve ser pelo menos 30 minutos após o início.";
    }
    if (computedRange.hours > 24 * 30) {
      return "A duração não pode exceder 30 dias.";
    }
    return null;
  };

  const buildInput = () => {
    if (!computedRange) throw new Error("Data ou hora inválida.");
    return {
      vehicleId: vehicleId || null,
      customerId,
      bayId: bayId || null,
      technicianId: technicianId || null,
      quoteId: appointment?.quoteId ?? null,
      startTime: computedRange.startIso,
      endTime: computedRange.endIso,
      estimatedHours: computedRange.hours,
      status,
      notes: notes.trim() || undefined,
      location: richFields.location.trim() || undefined,
      colorId: richFields.colorId || undefined,
      recurrenceRule: richFields.recurrenceRule.trim() || undefined,
      attendees: richFields.attendees.length > 0 ? richFields.attendees : [],
      reminders: richFields.reminders ?? null,
      transparency: richFields.transparency,
      visibility: richFields.visibility,
      createMeetRoom: richFields.createMeetRoom,
    };
  };

  const handleSave = async (force = false) => {
    if (saving) return;
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      setConflicts(null);
      return;
    }
    let input: ReturnType<typeof buildInput>;
    try {
      input = buildInput();
    } catch (buildError) {
      setError(buildError instanceof Error ? buildError.message : "Dados inválidos.");
      return;
    }

    setSaving(true);
    setError(null);
    setConflicts(null);
    try {
      if (convertingExternalEvent && !force) {
        const result = await convertExternalEventToAppointmentAction(
          convertingExternalEvent.id,
          input
        );
        if (result.ok) {
          onSaved(undefined, result.syncError);
          return;
        }
        if (result.error === "CONFLICT" && result.conflicts?.length) {
          setConflicts(
            result.conflicts.map((conflict) => `${conflict.label} (${conflict.resource})`)
          );
          return;
        }
        setError(result.error || "Erro ao converter evento em marcação.");
        return;
      }

      if (force) {
        const result = await forceSaveAppointmentAction(input, appointment?.id);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        onSaved(undefined, result.googleSyncWarning);
        return;
      }

      const result = await saveAppointmentAction(input, appointment?.id);
      if (result.ok) {
        onSaved(undefined, result.googleSyncWarning);
        return;
      }
      if (result.error === "CONFLICT" && result.conflicts?.length) {
        setConflicts(
          result.conflicts.map(
            (conflict) => `${conflict.label} (${conflict.resource})`
          )
        );
        return;
      }
      setError(result.error || "Erro ao guardar a marcação.");
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : "Erro ao guardar a marcação."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = async () => {
    if (!appointment || saving) return;
    setSaving(true);
    setError(null);
    try {
      const result = await cancelAppointmentAction(appointment.id);
      if (!result.ok) {
        setError(result.error || "Erro ao cancelar a marcação.");
        return;
      }
      onSaved(appointment.id, result.googleSyncWarning);
    } catch (cancelError) {
      setError(
        cancelError instanceof Error ? cancelError.message : "Erro ao cancelar a marcação."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async () => {
    if (!appointment || saving || duplicating) return;
    setDuplicating(true);
    setError(null);
    try {
      const nextDateKey = civilDateKey(addCivilDays(civilDateFromKey(date), 1));
      const nextStartIso = workshopIsoFromWallTime(nextDateKey, allDay ? "00:00" : startTime);
      if (!nextStartIso) {
        throw new Error("Data inválida para duplicar marcação.");
      }
      const hours = computedRange?.hours ?? (appointment.estimatedHours || 2);
      const nextEndIso = new Date(
        new Date(nextStartIso).getTime() + hours * 3600000
      ).toISOString();
      const result = await duplicateAppointmentAction(
        appointment.id,
        nextStartIso,
        nextEndIso
      );
      if (!result.ok) {
        setError(result.error || "Erro ao duplicar a marcação.");
        return;
      }
      onSaved(undefined, result.googleSyncWarning);
    } catch (dupError) {
      setError(
        dupError instanceof Error ? dupError.message : "Erro ao duplicar a marcação."
      );
    } finally {
      setDuplicating(false);
    }
  };

  const handleRetrySync = async () => {
    if (!appointment || retryingSync) return;
    setRetryingSync(true);
    setError(null);
    const res = await retryAppointmentGoogleSyncAction(appointment.id);
    setRetryingSync(false);
    if (!res.ok) {
      setError(res.error || "Falha ao sincronizar com Google Calendar.");
      return;
    }
    onSaved();
  };

  const inputClass =
    "h-10 w-full rounded-sm border border-white/[0.08] bg-[#15191a] px-3 text-sm text-[#f1ede5] transition-colors focus:border-[#d3a548]";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#050606]/85 p-3 sm:p-4 backdrop-blur-sm">
      <div
        ref={dialogRef}
        className="relative my-auto flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[18px] border border-white/[0.12] bg-[#101314] text-[#f1ede5] shadow-[0_24px_60px_rgba(0,0,0,0.6)]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="appointment-modal-title"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-white/[0.08] px-6 py-4">
          <div className="flex flex-col gap-1">
            <h2 id="appointment-modal-title" className="text-lg font-bold">
              {convertingExternalEvent
                ? "Converter evento Google em marcação"
                : mode === "edit"
                  ? "Editar marcação"
                  : "Nova marcação"}
            </h2>
            <span className="text-[11px] text-[#8a9092]">
              {formatShortDate(date)} · hora de Lisboa
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="cursor-pointer rounded-lg p-1.5 hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-50"
            aria-label="Fechar"
          >
            <X className="h-5 w-5 text-[#a9adae]" />
          </button>
        </div>

        <div className="min-h-0 flex-1 max-h-[calc(90vh-140px)] overflow-y-auto overscroll-contain px-6 py-4">

        {convertingExternalEvent && (
          <div className="mt-4 rounded-md border border-[#6e93b5]/40 bg-[#6e93b5]/10 px-3.5 py-2.5 text-xs text-[#b7d3eb]">
            Evento Google: <strong className="text-[#f1ede5]">{convertingExternalEvent.title}</strong>.
            Escolhe a viatura e a baia para converter em marcação de oficina mantendo a ligação no Google Calendar.
          </div>
        )}

        {mode === "edit" && appointment?.googleSync && (
          <div
            className={`mt-4 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3.5 py-2.5 text-xs ${appointment.googleSync.syncStatus === "conflict"
              ? "border-[#f05a50]/40 bg-[#f05a50]/10 text-[#f78e85]"
              : appointment.googleSync.syncStatus === "error" ||
                appointment.googleSync.syncStatus === "pending"
                ? "border-[#d3a548]/40 bg-[#1f1b14] text-[#f7d46d]"
                : "border-[#68a46b]/30 bg-[#68a46b]/10 text-[#8cc78f]"
              }`}
          >
            <span className="flex items-center gap-2">
              {appointment.googleSync.syncStatus === "synced" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span>
                {appointment.googleSync.syncStatus === "synced"
                  ? "Sincronizado com Google Calendar"
                  : appointment.googleSync.lastError || "Sincronização Google pendente"}
              </span>
            </span>
            <div className="flex items-center gap-2">
              {appointment.googleSync.htmlLink && (
                <a
                  href={appointment.googleSync.htmlLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded border border-white/[0.15] px-2 py-0.5 text-[11px] text-[#f1ede5] hover:bg-white/[0.06]"
                >
                  <span>Google</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
              {(appointment.googleSync.syncStatus === "error" ||
                appointment.googleSync.syncStatus === "pending" ||
                appointment.googleSync.syncStatus === "conflict") && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleRetrySync}
                    disabled={retryingSync}
                  >
                    <RefreshCw className={`h-3 w-3 ${retryingSync ? "animate-spin" : ""}`} />
                    <span>{retryingSync ? "A enviar…" : "Reenviar"}</span>
                  </Button>
                )}
            </div>
          </div>
        )}

        {conflicts && (
          <div
            role="alert"
            className="mt-4 flex flex-col gap-2 rounded-md border border-[#f05a50]/40 bg-[#f05a50]/10 p-3.5"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[#f05a50]">
              <AlertTriangle className="h-4 w-4" />
              Conflito de recursos detetado
            </div>
            <ul className="list-disc pl-4 text-[11px] text-[#a9adae]">
              {conflicts.map((conflict) => (
                <li key={conflict}>{conflict}</li>
              ))}
            </ul>
            <p className="text-[11px] text-[#8a9092]">
              Se guardares mesmo assim, vais criar uma sobreposição de baia,
              técnico ou viatura. Ajusta os campos e volta a guardar para validar
              de novo.
            </p>
          </div>
        )}

        <div className="mt-4 flex flex-col gap-3.5">
          {mode === "create" && !convertingExternalEvent && onSwitchToGoogleEvent && (
            <div className="flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#15191a] p-1">
              <button
                type="button"
                className="flex-1 rounded-sm border border-[#d3a548]/40 bg-[#1f1b14] px-3 py-1.5 text-xs font-semibold text-[#f7d46d]"
              >
                Marcação Oficina (Viatura &amp; Baia)
              </button>
              <button
                type="button"
                onClick={() => onSwitchToGoogleEvent(date, startTime)}
                className="flex-1 cursor-pointer rounded-sm px-3 py-1.5 text-xs font-medium text-[#a9adae] transition-colors hover:text-[#f1ede5]"
              >
                Evento Google / Bloqueio
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-xs font-semibold text-[#a9adae]">
              Trabalho
              <select
                value={selectedJob}
                onChange={(event) => {
                  const job = event.target.value;
                  setSelectedJob(job);
                  if (job && !notes.trim()) {
                    setNotes(job);
                  }
                  if (!isVehicleOptionalJob(job) && !vehicleId && filteredVehicles.length > 0) {
                    setVehicleId(filteredVehicles[0].id);
                  }
                  if (isVehicleOptionalJob(job)) {
                    setBayId("");
                  } else if (!bayId && bays.length > 0) {
                    setBayId(bays[0].id);
                  }
                }}
                className={`${inputClass} cursor-pointer`}
              >
                <option value="">Selecionar trabalho…</option>
                {WORKSHOP_JOB_OPTIONS.map((job) => (
                  <option key={job} value={job}>
                    {job}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-[#a9adae]">
              Cliente
              <select
                value={customerId}
                onChange={(event) => {
                  const nextCustomerId = event.target.value;
                  setCustomerId(nextCustomerId);
                  const currentVeh = vehicles.find((v) => v.id === vehicleId);
                  if (nextCustomerId && (!currentVeh || currentVeh.customerId !== nextCustomerId)) {
                    const match = vehicles.find((v) => v.customerId === nextCustomerId);
                    setVehicleId(match?.id ?? "");
                  }
                }}
                className={`${inputClass} cursor-pointer`}
              >
                <option value="">Todos os clientes</option>
                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-[#a9adae]">
              Viatura{vehicleOptional ? " (opcional)" : ""}
              <select
                value={vehicleId}
                onChange={(event) => {
                  const nextVehicleId = event.target.value;
                  setVehicleId(nextVehicleId);
                  const ownerId =
                    vehicles.find((vehicle) => vehicle.id === nextVehicleId)?.customerId ?? "";
                  if (ownerId) setCustomerId(ownerId);
                }}
                className={`${inputClass} cursor-pointer`}
                disabled={!vehicleOptional && filteredVehicles.length === 0}
              >
                {vehicleOptional ? (
                  <option value="">Sem viatura (opcional)</option>
                ) : (
                  filteredVehicles.length === 0 && <option value="">Sem viaturas</option>
                )}
                {filteredVehicles.map((vehicle) => (
                  <option key={vehicle.id} value={vehicle.id}>
                    {vehicle.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {((!vehicleOptional && vehicles.length > 0 && !selectedVehicleHasOwner) ||
            (Boolean(vehicleId) && !selectedVehicleHasOwner)) && (
            <p className="rounded-sm border border-[#f05a50]/40 bg-[#2a1210] p-3 text-[11px] font-semibold text-[#f78e85]">
              Esta viatura não tem proprietário associado. Associa um cliente no
              CRM (Viaturas) antes de agendar.
            </p>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-semibold text-[#a9adae]">
              Baia{vehicleOptional ? " (opcional)" : ""}
              <select
                value={bayId}
                onChange={(event) => setBayId(event.target.value)}
                className={`${inputClass} cursor-pointer`}
                disabled={!vehicleOptional && bays.length === 0}
              >
                {vehicleOptional ? (
                  <option value="">Sem baia (fora das instalações)</option>
                ) : (
                  bays.length === 0 && <option value="">Sem baias</option>
                )}
                {bays.map((bay) => (
                  <option key={bay.id} value={bay.id}>
                    {bay.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[#a9adae]">
              Técnico
              <select
                value={technicianId}
                onChange={(event) => setTechnicianId(event.target.value)}
                className={`${inputClass} cursor-pointer`}
              >
                <option value="">Sem técnico</option>
                {technicians.map((technician) => (
                  <option key={technician.id} value={technician.id}>
                    {technician.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-[#f1ede5]">
              <input
                type="checkbox"
                checked={allDay}
                onChange={(event) => setAllDay(event.target.checked)}
                className="h-4 w-4 accent-[#d3a548]"
              />
              <span>Todo o dia</span>
            </label>
            <div className="flex items-center gap-2 text-[11px] text-[#8a9092]">
              {computedRange && (
                <span
                  className={`rounded border px-2 py-0.5 font-mono ${
                    computedRange.hours === 0
                      ? "border-[#f05a50]/40 bg-[#2a1210] text-[#f78e85]"
                      : "border-white/[0.08] bg-[#15191a] text-[#f7d46d]"
                  }`}
                  title="Seg–Sex 8h (08:30–17:30) · Sáb 4h (09:00–13:00) · Domingos e feriados PT 0h"
                >
                  {formatHours(computedRange.hours)}
                  {computedRange.summary.totalCalendarDays > 1 &&
                    computedRange.summary.workingDays > 0 &&
                    ` (${[
                      computedRange.summary.weekdayWorkdays > 0
                        ? `${computedRange.summary.weekdayWorkdays}d × ${WORKDAY_HOURS}h`
                        : null,
                      computedRange.summary.saturdayWorkdays > 0
                        ? `${computedRange.summary.saturdayWorkdays}sáb × ${SATURDAY_HOURS}h`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" + ")})`}
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <Globe className="h-3.5 w-3.5" />
                Fuso horário: Lisboa (Europe/Lisbon)
              </span>
            </div>
          </div>

          {computedRange &&
            (computedRange.summary.holidays.length > 0 ||
              computedRange.summary.sundayDays > 0 ||
              (computedRange.summary.totalCalendarDays === 1 &&
                computedRange.summary.saturdayWorkdays === 1)) && (
              <div className="rounded-md border border-[#d3a548]/35 bg-[#1f1b14]/70 px-3 py-2 text-[11px] text-[#f7d46d]">
                {computedRange.summary.workingDays === 0 ? (
                  <span>
                    <strong>Encerrado</strong> (
                    {computedRange.summary.holidays.length > 0
                      ? computedRange.summary.holidays
                          .map((h) => `${formatShortDate(h.dateKey)} — ${h.name}`)
                          .join(", ")
                      : "Domingo — dia de descanso"}
                    ). Calculadas <strong>0h</strong> por defeito (exceção manual permitida).
                  </span>
                ) : (
                  <div className="flex flex-col gap-0.5">
                    {computedRange.summary.holidays.length > 0 && (
                      <span>
                        Feriado(s) em Portugal excluído(s):{" "}
                        <strong>
                          {computedRange.summary.holidays
                            .map((h) => `${formatShortDate(h.dateKey)} (${h.name})`)
                            .join(", ")}
                        </strong>
                        .
                      </span>
                    )}
                    {computedRange.summary.sundayDays > 0 && (
                      <span>
                        Domingo(s) excluído(s) do cálculo (dia de descanso — encerrado).
                      </span>
                    )}
                    {computedRange.summary.totalCalendarDays === 1 &&
                      computedRange.summary.saturdayWorkdays === 1 && (
                        <span>
                          Sábado: horário da oficina das 09:00 às 13:00 (máx. {SATURDAY_HOURS}h).
                        </span>
                      )}
                  </div>
                )}
              </div>
            )}

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <label className="flex flex-col gap-1 text-xs font-semibold text-[#a9adae]">
              Data de início
              <input
                type="date"
                value={date}
                onChange={(event) => {
                  const nextStart = event.target.value;
                  setDate(nextStart);
                  if (endDate < nextStart) setEndDate(nextStart);
                }}
                className={inputClass}
              />
            </label>
            {!allDay && (
              <>
                <label className="flex flex-col gap-1 text-xs font-semibold text-[#a9adae]">
                  Hora de início
                  <input
                    type="time"
                    value={startTime}
                    onChange={(event) => setStartTime(event.target.value)}
                    className={inputClass}
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold text-[#a9adae]">
                  Hora de fim
                  <input
                    type="time"
                    value={endTime}
                    onChange={(event) => setEndTime(event.target.value)}
                    className={inputClass}
                  />
                </label>
              </>
            )}
            <label className="flex flex-col gap-1 text-xs font-semibold text-[#a9adae]">
              Data de fim
              <input
                type="date"
                value={endDate}
                min={date}
                onChange={(event) => setEndDate(event.target.value)}
                className={inputClass}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-semibold text-[#a9adae]">
              Estado
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value as AppointmentStatus)}
                className={`${inputClass} cursor-pointer`}
              >
                {statusOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            {appointment?.quoteNumber && (
              <div className="flex flex-col gap-1 text-xs font-semibold text-[#a9adae]">
                Orçamento
                <span className="flex h-10 items-center rounded-sm border border-white/[0.08] bg-[#0d0f10] px-3 font-mono text-sm text-[#f1ede5]">
                  {appointment.quoteNumber}
                </span>
              </div>
            )}
          </div>

          <label className="flex flex-col gap-1 text-xs font-semibold text-[#a9adae]">
            Serviço / Descrição
            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={2}
              className="w-full resize-none rounded-sm border border-white/[0.08] bg-[#15191a] px-3 py-2 text-sm text-[#f1ede5] transition-colors focus:border-[#d3a548]"
              placeholder="Ex: Full PPF — prioridade entrega sexta"
            />
          </label>

          <GoogleEventOptionsPanel
            value={richFields}
            onChange={setRichFields}
            meetLink={appointment?.meetLink ?? convertingExternalEvent?.meetLink}
            calendarName={calendarName}
            collapsible={false}
          />

          {error && (
            <p role="alert" className="text-xs font-semibold text-[#f05a50]">
              {error}
            </p>
          )}
        </div>

        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] bg-[#101314] px-6 py-4">
          {mode === "edit" ? (
            <div className="flex flex-wrap items-center gap-2">
              {confirmCancel ? (
                <>
                  <span className="text-[11px] font-semibold text-[#f78e85]">
                    Cancelar esta marcação?
                  </span>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={handleCancel}
                    disabled={saving || duplicating}
                  >
                    <span>Confirmar</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmCancel(false)}
                    disabled={saving || duplicating}
                  >
                    <span>Voltar</span>
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setConfirmCancel(true)}
                    disabled={saving || duplicating}
                    className="border-[#f05a50]/40 text-[#f05a50] hover:bg-[#f05a50]/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Cancelar marcação</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleDuplicate}
                    disabled={saving || duplicating}
                    title="Criar uma cópia desta marcação no dia seguinte"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{duplicating ? "A duplicar…" : "Duplicar (+1 dia)"}</span>
                  </Button>
                  {canManageFinance && appointment && appointment.status !== "cancelled" && onRegisterIncome && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onRegisterIncome(appointment)}
                      disabled={saving || duplicating}
                      className="border-[#68a46b]/40 text-[#68a46b] hover:bg-[#142618]"
                      title="Registar entrada financeira para este trabalho"
                    >
                      <Euro className="h-3.5 w-3.5" />
                      <span>
                        {recordedIncome && recordedIncome > 0
                          ? `Entrada: ${formatCurrency(recordedIncome)}`
                          : "Registar Entrada (€)"}
                      </span>
                    </Button>
                  )}
                </>
              )}
            </div>
          ) : (
            <span />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={saving || duplicating}
            >
              <span>Fechar</span>
            </Button>
            {conflicts && (
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={() => handleSave(true)}
                disabled={saving || duplicating}
              >
                <span>Guardar com sobreposição</span>
              </Button>
            )}
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => handleSave(false)}
              disabled={saving || duplicating || vehicles.length === 0 || bays.length === 0}
            >
              <span>{saving ? "A guardar…" : mode === "edit" ? "Guardar alterações" : "Criar marcação"}</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function AppointmentIncomeModal({
  appointment,
  accounts,
  categories,
  onClose,
  onSaved,
}: {
  appointment: Appointment;
  accounts: BankAccount[];
  categories: TransactionCategory[];
  onClose: () => void;
  onSaved: (amount: number) => void;
}) {
  const defaultCat =
    categories.find((c) => c.name === "Serviços oficina")?.id ??
    categories.find((c) => c.name === "Receitas avulsas")?.id ??
    "";
  const [amount, setAmount] = useState("");
  const [vatAmount, setVatAmount] = useState("");
  const [serviceCategory, setServiceCategory] = useState(() =>
    inferServiceCategoryFromTitle(appointment.serviceTitle)
  );
  const [jobTitle, setJobTitle] = useState(appointment.serviceTitle);
  const [categoryId, setCategoryId] = useState(defaultCat);
  const [bankAccountId, setBankAccountId] = useState(accounts[0]?.id ?? "");
  const [paymentMethod, setPaymentMethod] = useState("bank_transfer");
  const [occurredAt, setOccurredAt] = useState(appointment.date || todayWorkshopDateKey());
  const [reference, setReference] = useState(appointment.quoteNumber ?? "");
  const [description, setDescription] = useState(
    appointment.vehiclePlate
      ? `${appointment.serviceTitle} — ${appointment.vehicleModel} (${appointment.vehiclePlate})`
      : `${appointment.serviceTitle} — ${appointment.customerName}`
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyVatRate = (rate: number) => {
    const val = Number(amount.replace(",", "."));
    if (!Number.isFinite(val) || val <= 0) return;
    setVatAmount(includedVatFromGross(val, rate).toFixed(2));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(amount.replace(",", "."));
    if (!Number.isFinite(val) || val <= 0) {
      setError("Introduz o valor pelo qual o serviço foi feito.");
      return;
    }
    const vatVal = Number(vatAmount.replace(",", ".")) || 0;
    if (!Number.isFinite(vatVal) || vatVal < 0 || vatVal > val) {
      setError("O IVA tem de estar entre 0 e o valor total.");
      return;
    }
    const occurredAtIso = workshopIsoFromWallTime(occurredAt, "12:00");
    if (!occurredAtIso) {
      setError("Data inválida.");
      return;
    }
    setSaving(true);
    setError(null);
    const res = await createTransactionAction({
      type: "income",
      occurredAt: occurredAtIso,
      amount: val,
      vatAmount: vatVal,
      categoryId: categoryId || undefined,
      bankAccountId: bankAccountId || undefined,
      customerId: appointment.customerId,
      vehicleId: appointment.vehicleId || undefined,
      appointmentId: appointment.id,
      serviceCategory: serviceCategory || undefined,
      jobTitle: jobTitle.trim() || undefined,
      description: description.trim() || undefined,
      paymentMethod,
      reference: reference.trim() || undefined,
    });
    setSaving(false);
    if (res.ok) {
      onSaved(val);
    } else {
      setError(res.error ?? "Erro ao registar entrada.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Registar entrada do serviço"
    >
      <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-[16px] border border-white/[0.1] bg-[#101314] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.08] p-5">
          <div>
            <h2 className="text-sm font-bold text-[#f1ede5]">Registar Entrada (€)</h2>
            <p className="text-[11px] text-[#8a9092]">
              {appointment.customerName} ·{" "}
              {appointment.vehiclePlate
                ? `${appointment.vehicleModel} (${appointment.vehiclePlate})`
                : appointment.serviceTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-[#8a9092] hover:bg-white/[0.06] hover:text-[#f1ede5]"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="min-h-0 flex-1 max-h-[calc(90vh-88px)] flex flex-col gap-3.5 overflow-y-auto overscroll-contain p-5">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="cal-inc-amount"
                className="text-[11px] font-bold uppercase tracking-wider text-[#d3a548]"
              >
                Valor recebido (€)
              </label>
              <input
                id="cal-inc-amount"
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0,00"
                className="h-10 rounded-md border border-white/[0.08] bg-[#0c0f10] px-3 font-mono text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]"
              />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="cal-inc-vat"
                  className="text-[11px] font-bold uppercase tracking-wider text-[#d3a548]"
                >
                  IVA (€)
                </label>
                <div className="flex items-center gap-1">
                  {[0, 23].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => applyVatRate(rate)}
                      className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-[#a9adae] hover:bg-[#1f1b14] hover:text-[#f7d46d]"
                    >
                      {rate}%
                    </button>
                  ))}
                </div>
              </div>
              <input
                id="cal-inc-vat"
                type="number"
                step="0.01"
                min="0"
                value={vatAmount}
                onChange={(e) => setVatAmount(e.target.value)}
                placeholder="0,00"
                className="h-10 rounded-md border border-white/[0.08] bg-[#0c0f10] px-3 font-mono text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="cal-inc-service"
                className="text-[11px] font-bold uppercase tracking-wider text-[#d3a548]"
              >
                Categoria do Serviço
              </label>
              <select
                id="cal-inc-service"
                value={serviceCategory}
                onChange={(e) => setServiceCategory(e.target.value)}
                className="h-10 rounded-md border border-white/[0.08] bg-[#0c0f10] px-2.5 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]"
              >
                <option value="">— Opcional —</option>
                {SERVICE_CATEGORY_OPTIONS.map((sc) => (
                  <option key={sc} value={sc}>
                    {sc}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="cal-inc-job"
                className="text-[11px] font-bold uppercase tracking-wider text-[#d3a548]"
              >
                Trabalho
              </label>
              <input
                id="cal-inc-job"
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                className="h-10 rounded-md border border-white/[0.08] bg-[#0c0f10] px-3 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="cal-inc-account"
                className="text-[11px] font-bold uppercase tracking-wider text-[#d3a548]"
              >
                Conta
              </label>
              <select
                id="cal-inc-account"
                value={bankAccountId}
                onChange={(e) => setBankAccountId(e.target.value)}
                className="h-10 rounded-md border border-white/[0.08] bg-[#0c0f10] px-2.5 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]"
              >
                <option value="">— Sem conta —</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="cal-inc-method"
                className="text-[11px] font-bold uppercase tracking-wider text-[#d3a548]"
              >
                Método
              </label>
              <select
                id="cal-inc-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="h-10 rounded-md border border-white/[0.08] bg-[#0c0f10] px-2.5 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]"
              >
                <option value="bank_transfer">Transferência (BCP)</option>
                <option value="mbway">MB WAY</option>
                <option value="multibanco">Multibanco</option>
                <option value="cash">Dinheiro</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="cal-inc-date"
                className="text-[11px] font-bold uppercase tracking-wider text-[#d3a548]"
              >
                Data
              </label>
              <input
                id="cal-inc-date"
                type="date"
                value={occurredAt}
                onChange={(e) => setOccurredAt(e.target.value)}
                className="h-10 rounded-md border border-white/[0.08] bg-[#0c0f10] px-3 font-mono text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="cal-inc-ref"
                className="text-[11px] font-bold uppercase tracking-wider text-[#d3a548]"
              >
                Referência / Fatura
              </label>
              <input
                id="cal-inc-ref"
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Ex.: FT2026/..."
                className="h-10 rounded-md border border-white/[0.08] bg-[#0c0f10] px-3 font-mono text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="cal-inc-cat"
              className="text-[11px] font-bold uppercase tracking-wider text-[#d3a548]"
            >
              Categoria contabilística
            </label>
            <select
              id="cal-inc-cat"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="h-10 rounded-md border border-white/[0.08] bg-[#0c0f10] px-2.5 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]"
            >
              <option value="">— Sem categoria —</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label
              htmlFor="cal-inc-desc"
              className="text-[11px] font-bold uppercase tracking-wider text-[#d3a548]"
            >
              Descrição
            </label>
            <input
              id="cal-inc-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="h-10 rounded-md border border-white/[0.08] bg-[#0c0f10] px-3 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-md border border-[#c96a6a]/40 bg-[#2b1616] px-3 py-2 text-xs text-[#c96a6a]"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              <span>Cancelar</span>
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={saving}>
              <span>{saving ? "A registar…" : "Registar Entrada"}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
