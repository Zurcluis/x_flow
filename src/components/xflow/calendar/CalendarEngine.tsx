"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useUrlState } from "@/lib/url-state";
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  CalendarDays,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  List,
  Plus,
  Repeat,
  Search,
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
  WorkshopBay,
} from "@/domains/calendar/types";
import { getGoogleColorHex } from "@/domains/calendar/google-sync";
import {
  addCivilDays,
  civilDateFromKey,
  civilDateKey,
  civilToday,
  isoFromCivil,
  itemCoversDay,
  resolveInclusiveDaySpan,
  startOfCivilWeek,
  todayWorkshopDateKey,
  workshopDateKey,
  workshopMinutes,
  workshopTime,
} from "@/domains/calendar/datetime";
import {
  appointmentAppearsOnDay,
  calculatePortugalWorkingHoursBetween,
  getPortugalHolidayName,
  isSaturdayDay,
  isSundayDay,
} from "@/domains/calendar/holidays-pt";
import { WorkshopMap } from "@/components/xflow/calendar/WorkshopMap";
import {
  ExternalEventModal,
  GoogleCalendarSettingsModal,
  GoogleSyncStrip,
} from "@/components/xflow/calendar/GoogleCalendarModals";
import {
  moveAppointmentAction,
  moveExternalCalendarEventAction,
  syncGoogleCalendarAction,
} from "@/app/actions/calendar";
import { formatCurrency } from "@/lib/formatting";
import { AppointmentModal } from "@/components/xflow/calendar/AppointmentModal";
import { AppointmentIncomeModal } from "@/components/xflow/calendar/AppointmentIncomeModal";
import {
  ViewMode,
  EngineProps,
  SlotInfo,
  ModalState,
  ExternalModalState,
  Feedback,
  DAY_START_H,
  DAY_END_H,
  PX_PER_HOUR,
  SNAP_MINUTES,
  WEEKDAYS_SHORT,
  MONTHS,
  SERVICE_LABEL,
  STATUS_OPTIONS,
  dateHeadingFormatter,
  fullDateFormatter,
  pad,
  capitalize,
  formatHours,
  formatShortDate,
  statusColor,
  statusLabel,
  badgeVariant,
  appointmentStart,
  appointmentDurationMs,
  layoutDayItems,
  SummaryCard,
  MonthEventChip,
  MonthExternalEventChip,
  DEFAULT_SYNC_STATUS,
} from "@/components/xflow/calendar/calendar-engine-shared";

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
  const [view, setView] = useUrlState<ViewMode>("view", "week", ["day", "week", "month"]);
  const defaultDateKey = civilDateKey(civilToday());
  const [urlDateKey, setUrlDateKey] = useUrlState<string>("date", defaultDateKey);
  const cursor = useMemo(() => civilDateFromKey(urlDateKey), [urlDateKey]);
  const setCursor = (next: Date) => setUrlDateKey(civilDateKey(next));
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
  const [filterBayId, setFilterBayId] = useUrlState<string>("bay", "");
  const [filterTechnicianId, setFilterTechnicianId] = useState("");
  const [filterStatus, setFilterStatus] = useState<"" | AppointmentStatus>("");
  const [filterSource, setFilterSource] = useUrlState<"all" | "workshop" | "google">(
    "source",
    "all",
    ["all", "workshop", "google"]
  );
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
        appointmentAppearsOnDay(appointment.startIso, appointment.endIso, appointment.date, todayKey)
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
      appointmentAppearsOnDay(appointment.startIso, appointment.endIso, appointment.date, key)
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
                        appointmentAppearsOnDay(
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

