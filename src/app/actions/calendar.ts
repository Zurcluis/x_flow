"use server";

import { revalidatePath } from "next/cache";
import {
  Appointment,
  AppointmentStatus,
  ExternalCalendarEvent,
  GoogleCalendarOption,
  WorkshopBay,
} from "@/domains/calendar/types";
import {
  AppointmentConflictError,
  createBay,
  deleteBay,
  updateBay,
  assignVehicleToBay,
  createAppointment,
  getAppointmentById,
  getAppointmentConflicts,
  cancelAppointment,
  moveAppointment,
  updateAppointment,
  AppointmentInput,
  ConflictInfo,
  BayInput,
} from "@/server/calendar";
import {
  convertExternalEventToAppointment,
  createExternalEventWithGoogle,
  deleteExternalEventWithGoogle,
  ensureGoogleCalendarWatch,
  listSelectableGoogleCalendars,
  moveExternalEventWithGoogle,
  pushAppointmentToGoogle,
  selectTargetGoogleCalendar,
  syncGoogleCalendar,
  updateExternalEventWithGoogle,
  type CalendarSyncReport,
  type ExternalEventInput,
} from "@/server/calendar/sync";
import { assertManagementAccess, requireAuth, type AuthContext } from "@/server/auth";
import { hasRole, SCHEDULING_ROLES } from "@/lib/roles";

function assertSchedulingAccess(auth: AuthContext): void {
  if (!hasRole(auth.role, SCHEDULING_ROLES)) {
    throw new Error("Sem permissão para gerir a agenda.");
  }
}

export type AppointmentResult =
  | {
      ok: true;
      appointmentId?: string;
      conflicts?: ConflictInfo[];
      googleSynced?: boolean;
      googleSyncWarning?: string;
    }
  | { ok: false; error: string; conflicts?: ConflictInfo[] };

async function tryPushToGoogle(
  organizationId: string,
  appointmentId: string
): Promise<{ googleSynced: boolean; googleSyncWarning?: string }> {
  try {
    const res = await pushAppointmentToGoogle(organizationId, appointmentId);
    if (res.synced) return { googleSynced: true };
    return { googleSynced: false, googleSyncWarning: res.error };
  } catch (err) {
    return {
      googleSynced: false,
      googleSyncWarning: err instanceof Error ? err.message : "Erro ao sincronizar com Google Calendar.",
    };
  }
}

export async function getAppointmentConflictsAction(
  input: AppointmentInput,
  excludeAppointmentId?: string
): Promise<ConflictInfo[]> {
  const auth = await requireAuth();
  assertSchedulingAccess(auth);
  const organizationId = auth.organizationId;
  return getAppointmentConflicts(organizationId, input, excludeAppointmentId);
}

export async function saveAppointmentAction(
  input: AppointmentInput,
  appointmentId?: string
): Promise<AppointmentResult> {
  const auth = await requireAuth();
  try {
    assertSchedulingAccess(auth);
    const organizationId = auth.organizationId;
    const saved = appointmentId
      ? await updateAppointment(organizationId, appointmentId, input)
      : await createAppointment(organizationId, input);
    const push = await tryPushToGoogle(organizationId, saved.id);
    revalidatePath("/calendar");
    revalidatePath("/");
    revalidatePath("/production");
    return {
      ok: true,
      appointmentId: saved.id,
      conflicts: [],
      googleSynced: push.googleSynced,
      googleSyncWarning: push.googleSyncWarning,
    };
  } catch (e) {
    if (e instanceof AppointmentConflictError) {
      return { ok: false, error: "CONFLICT", conflicts: e.conflicts };
    }
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro ao guardar a marcação.",
    };
  }
}

export async function forceSaveAppointmentAction(
  input: AppointmentInput,
  appointmentId?: string
): Promise<AppointmentResult> {
  const auth = await requireAuth();
  try {
    assertSchedulingAccess(auth);
    const organizationId = auth.organizationId;
    const options = { checkConflicts: false };
    const saved = appointmentId
      ? await updateAppointment(organizationId, appointmentId, input, options)
      : await createAppointment(organizationId, input, options);
    const push = await tryPushToGoogle(organizationId, saved.id);
    revalidatePath("/calendar");
    revalidatePath("/");
    revalidatePath("/production");
    return {
      ok: true,
      appointmentId: saved.id,
      googleSynced: push.googleSynced,
      googleSyncWarning: push.googleSyncWarning,
    };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro ao guardar a marcação.",
    };
  }
}

export async function moveAppointmentAction(
  appointmentId: string,
  newStartIso: string,
  newEndIso: string,
  bayId?: string
): Promise<AppointmentResult> {
  const auth = await requireAuth();
  try {
    assertSchedulingAccess(auth);
    const organizationId = auth.organizationId;
    const newStart = new Date(newStartIso);
    const newEnd = new Date(newEndIso);
    if (Number.isNaN(newStart.getTime()) || Number.isNaN(newEnd.getTime())) {
      return { ok: false, error: "Data ou hora inválida." };
    }
    const moved = await moveAppointment(organizationId, appointmentId, newStart, newEnd, bayId);
    const push = await tryPushToGoogle(organizationId, moved.id);
    revalidatePath("/calendar");
    revalidatePath("/");
    return {
      ok: true,
      appointmentId: moved.id,
      googleSynced: push.googleSynced,
      googleSyncWarning: push.googleSyncWarning,
    };
  } catch (e) {
    if (e instanceof AppointmentConflictError) {
      return { ok: false, error: "CONFLICT", conflicts: e.conflicts };
    }
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro ao mover a marcação.",
    };
  }
}

export async function cancelAppointmentAction(appointmentId: string): Promise<AppointmentResult> {
  const auth = await requireAuth();
  try {
    assertSchedulingAccess(auth);
    const organizationId = auth.organizationId;
    await cancelAppointment(organizationId, appointmentId);
    const push = await tryPushToGoogle(organizationId, appointmentId);
    revalidatePath("/calendar");
    revalidatePath("/");
    return {
      ok: true,
      appointmentId,
      googleSynced: push.googleSynced,
      googleSyncWarning: push.googleSyncWarning,
    };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro ao cancelar a marcação.",
    };
  }
}

export async function duplicateAppointmentAction(
  appointmentId: string,
  targetStartIso: string,
  targetEndIso: string
): Promise<AppointmentResult> {
  const auth = await requireAuth();
  try {
    assertSchedulingAccess(auth);
    const organizationId = auth.organizationId;
    const source = await getAppointmentById(organizationId, appointmentId);
    if (!source) return { ok: false, error: "Marcação de origem não encontrada." };

    const start = new Date(targetStartIso);
    const end = new Date(targetEndIso);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      return { ok: false, error: "Intervalo de data/hora inválido." };
    }

    const hours = Math.round(Math.max(0.5, (end.getTime() - start.getTime()) / 3600000) * 100) / 100;
    const duplicated = await createAppointment(
      organizationId,
      {
        vehicleId: source.vehicleId,
        customerId: source.customerId,
        bayId: source.bayId,
        technicianId: source.technicianId ?? null,
        quoteId: source.quoteId ?? null,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        estimatedHours: hours,
        status: "scheduled",
        notes: source.notes,
        location: source.location ?? null,
        colorId: source.colorId ?? null,
        recurrenceRule: source.recurrenceRule ?? null,
        attendees: source.attendees,
        reminders: source.reminders ?? null,
        transparency: source.transparency ?? "opaque",
        visibility: source.visibility ?? "default",
        createMeetRoom: source.createMeetRoom,
      },
      { checkConflicts: false }
    );
    const push = await tryPushToGoogle(organizationId, duplicated.id);
    revalidatePath("/calendar");
    revalidatePath("/");
    return {
      ok: true,
      appointmentId: duplicated.id,
      googleSynced: push.googleSynced,
      googleSyncWarning: push.googleSyncWarning,
    };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro ao duplicar a marcação.",
    };
  }
}

export async function moveExternalCalendarEventAction(
  localEventId: string,
  newStartIso: string,
  newEndIso: string
): Promise<{ ok: boolean; synced?: boolean; error?: string }> {
  const auth = await requireAuth();
  try {
    assertSchedulingAccess(auth);
    const res = await moveExternalEventWithGoogle(
      auth.organizationId,
      localEventId,
      newStartIso,
      newEndIso
    );
    revalidatePath("/calendar");
    return { ok: true, synced: res.synced, error: res.syncError };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro ao mover evento.",
    };
  }
}

export async function registerCalendarWatchAction(): Promise<{
  ok: boolean;
  active: boolean;
  address?: string;
}> {
  const auth = await requireAuth();
  assertManagementAccess(auth);
  const res = await ensureGoogleCalendarWatch(auth.organizationId);
  revalidatePath("/calendar");
  return { ok: true, active: res.active, address: res.address };
}

export type AppointmentStatusValue = AppointmentStatus;

// ── Sincronização Google Calendar (Composio) ────────────────────────────────

export async function syncGoogleCalendarAction(
  fullRescan = false
): Promise<{ ok: true; report: CalendarSyncReport } | { ok: false; error: string }> {
  const auth = await requireAuth();
  try {
    assertSchedulingAccess(auth);
    const report = await syncGoogleCalendar(auth.organizationId, { fullRescan });
    revalidatePath("/calendar");
    revalidatePath("/");
    return { ok: true, report };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro ao sincronizar o Google Calendar.",
    };
  }
}

export async function listSelectableGoogleCalendarsAction(): Promise<{
  ok: boolean;
  calendars: GoogleCalendarOption[];
  error?: string;
}> {
  const auth = await requireAuth();
  try {
    assertManagementAccess(auth);
    return await listSelectableGoogleCalendars(auth.organizationId);
  } catch (e) {
    return {
      ok: false,
      calendars: [],
      error: e instanceof Error ? e.message : "Sem permissão para consultar calendários Google.",
    };
  }
}

export async function selectTargetGoogleCalendarAction(
  calendarId: string,
  calendarName: string | null
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireAuth();
  try {
    assertManagementAccess(auth);
    const res = await selectTargetGoogleCalendar(auth.organizationId, calendarId, calendarName);
    if (res.ok) {
      await syncGoogleCalendar(auth.organizationId, { fullRescan: true }).catch(() => undefined);
      revalidatePath("/calendar");
    }
    return res;
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro ao selecionar calendário Google.",
    };
  }
}

export async function retryAppointmentGoogleSyncAction(
  appointmentId: string
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireAuth();
  try {
    assertSchedulingAccess(auth);
    const res = await pushAppointmentToGoogle(auth.organizationId, appointmentId);
    revalidatePath("/calendar");
    return { ok: res.synced, error: res.error };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro ao tentar sincronizar marcação.",
    };
  }
}

export async function saveExternalCalendarEventAction(
  input: ExternalEventInput,
  localEventId?: string
): Promise<
  | { ok: true; event: ExternalCalendarEvent; synced: boolean; syncError?: string }
  | { ok: false; error: string }
> {
  const auth = await requireAuth();
  try {
    assertSchedulingAccess(auth);
    const res = localEventId
      ? await updateExternalEventWithGoogle(auth.organizationId, localEventId, input)
      : await createExternalEventWithGoogle(auth.organizationId, input);
    revalidatePath("/calendar");
    return { ok: true, event: res.event, synced: res.synced, syncError: res.syncError };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro ao guardar evento do Google Calendar.",
    };
  }
}

export async function deleteExternalCalendarEventAction(
  localEventId: string
): Promise<{ ok: boolean; synced?: boolean; error?: string }> {
  const auth = await requireAuth();
  try {
    assertSchedulingAccess(auth);
    const res = await deleteExternalEventWithGoogle(auth.organizationId, localEventId);
    revalidatePath("/calendar");
    return { ok: res.ok, synced: res.synced, error: res.syncError };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro ao remover evento.",
    };
  }
}

export async function convertExternalEventToAppointmentAction(
  localEventId: string,
  input: AppointmentInput
): Promise<
  | {
      ok: true;
      appointment: Appointment;
      synced: boolean;
      syncError?: string;
    }
  | { ok: false; error: string; conflicts?: ConflictInfo[] }
> {
  const auth = await requireAuth();
  try {
    assertSchedulingAccess(auth);
    const res = await convertExternalEventToAppointment(
      auth.organizationId,
      localEventId,
      input
    );
    revalidatePath("/calendar");
    revalidatePath("/");
    revalidatePath("/production");
    return {
      ok: true,
      appointment: res.appointment,
      synced: res.synced,
      syncError: res.syncError,
    };
  } catch (e) {
    if (e instanceof AppointmentConflictError) {
      return { ok: false, error: "CONFLICT", conflicts: e.conflicts };
    }
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Erro ao converter evento em marcação.",
    };
  }
}

// ── Baías (mapa da oficina) ─────────────────────────────────────────────────

export async function createBayAction(
  input: BayInput
): Promise<{ ok: true; bay: WorkshopBay } | { ok: false; error: string }> {
  const auth = await requireAuth();
  try {
    assertManagementAccess(auth);
    const organizationId = auth.organizationId;
    const bay = await createBay(organizationId, input);
    revalidatePath("/calendar");
    return { ok: true, bay };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro ao criar a baia." };
  }
}

export async function updateBayAction(
  bayId: string,
  input: Partial<BayInput>
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireAuth();
  try {
    assertManagementAccess(auth);
    const organizationId = auth.organizationId;
    await updateBay(organizationId, bayId, input);
    revalidatePath("/calendar");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro ao atualizar a baia." };
  }
}

export async function deleteBayAction(bayId: string): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireAuth();
  try {
    assertManagementAccess(auth);
    const organizationId = auth.organizationId;
    const r = await deleteBay(organizationId, bayId);
    if (!r.ok) return r;
    revalidatePath("/calendar");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro ao eliminar a baia." };
  }
}

export async function assignVehicleToBayAction(
  vehicleId: string,
  bayId: string,
  date: string
): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireAuth();
  try {
    assertSchedulingAccess(auth);
    const organizationId = auth.organizationId;
    const r = await assignVehicleToBay(organizationId, vehicleId, bayId, date);
    if (r.ok) {
      if (r.appointmentId) {
        await tryPushToGoogle(organizationId, r.appointmentId);
      }
      revalidatePath("/calendar");
    }
    return r;
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro ao atribuir a viatura." };
  }
}
