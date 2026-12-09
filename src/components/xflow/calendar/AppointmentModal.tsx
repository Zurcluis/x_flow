"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Euro,
  ExternalLink,
  Globe,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Appointment,
  AppointmentStatus,
  ExternalCalendarEvent,
  WORKSHOP_JOB_OPTIONS,
  WorkshopBay,
  isVehicleOptionalJob,
} from "@/domains/calendar/types";
import {
  addCivilDays,
  civilDateFromKey,
  civilDateKey,
  parseDateKey,
  parseTime,
  todayWorkshopDateKey,
  workshopDateKey,
  workshopIsoFromWallTime,
  workshopTime,
} from "@/domains/calendar/datetime";
import {
  SATURDAY_HOURS,
  WORKDAY_HOURS,
  calculatePortugalWorkHours,
  type WorkingDaySpanSummary,
} from "@/domains/calendar/holidays-pt";
import {
  GoogleEventOptionsPanel,
  GoogleEventRichFields,
} from "@/components/xflow/calendar/GoogleCalendarModals";
import {
  cancelAppointmentAction,
  convertExternalEventToAppointmentAction,
  duplicateAppointmentAction,
  forceSaveAppointmentAction,
  retryAppointmentGoogleSyncAction,
  saveAppointmentAction,
} from "@/app/actions/calendar";
import { formatCurrency } from "@/lib/formatting";
import {
  type SlotInfo,
  STATUS_OPTIONS,
  pad,
  formatHours,
  formatShortDate,
} from "@/components/xflow/calendar/calendar-engine-shared";

export interface ModalProps {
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

export function AppointmentModal({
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

