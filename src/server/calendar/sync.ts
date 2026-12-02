import { randomBytes, randomUUID } from "node:crypto";
import {
  WORKSHOP_TIME_ZONE,
  addCivilDays,
  civilDateFromKey,
  civilDateKey,
} from "@/domains/calendar/datetime";
import {
  buildGoogleEventPayloadFromAppointment,
  computeAppointmentSyncHash,
  extractGoogleServiceNotesFromDescription,
  extractXflowAppointmentIdFromGoogleEvent,
  needsWatchRenewal,
  normalizeAttendeeEmails,
  parseGoogleEventDateBounds,
  resolvePublicWebhookBaseUrl,
} from "@/domains/calendar/google-sync";
import type {
  Appointment,
  CalendarRemindersConfig,
  CalendarSyncAccountRecord,
  CalendarSyncStatusSummary,
  CalendarTransparency,
  CalendarVisibility,
  ExternalCalendarEvent,
  GoogleCalendarOption,
} from "@/domains/calendar/types";
import {
  createAppointment,
  getAppointmentById,
  type AppointmentInput,
} from "@/server/calendar";
import {
  ComposioGoogleCalendarProvider,
  GoogleCalendarAuthError,
  extractMeetLinkFromRawEvent,
  type GoogleCalendarProvider,
  type GoogleCalendarRawEvent,
} from "./composio-google";
import {
  applyRemoteGoogleChangeToAppointment,
  deleteExternalCalendarEventRow,
  getCalendarSyncAccount,
  getCalendarSyncSummary,
  getExternalCalendarEventById,
  getLinkByAppointmentId,
  getLinkByExternalEventId,
  hashWatchToken,
  listPendingAppointmentIdsForPush,
  listPendingExternalEventsForPush,
  markExternalEventCancelledByExternalId,
  updateCalendarSyncAccountState,
  updateExternalCalendarEventById,
  upsertAppointmentCalendarLink,
  upsertCalendarSyncAccount,
  upsertExternalCalendarEvent,
} from "./sync-repository";

export interface CalendarSyncReport {
  ok: boolean;
  pulled: number;
  updatedAppointments: number;
  cancelledAppointments: number;
  conflicts: number;
  pushedAppointments: number;
  pushedExternalEvents: number;
  watchActive?: boolean;
  errors: string[];
  lastSyncedAt?: string;
}

export interface ExternalEventInput {
  title: string;
  description?: string;
  location?: string;
  startIso: string;
  endIso: string;
  allDay?: boolean;
  allDayStartDate?: string;
  allDayEndDate?: string;
  colorId?: string | null;
  recurrenceRule?: string | null;
  attendees?: string[];
  reminders?: CalendarRemindersConfig | null;
  transparency?: CalendarTransparency;
  visibility?: CalendarVisibility;
  createMeetRoom?: boolean;
}

function getProvider(provider?: GoogleCalendarProvider): GoogleCalendarProvider {
  return provider ?? new ComposioGoogleCalendarProvider();
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Erro desconhecido na sincronização Google Calendar.";
}

export async function ensureGoogleCalendarAccount(
  organizationId: string,
  provider = getProvider()
): Promise<CalendarSyncAccountRecord | null> {
  if (!provider.isConfigured()) return null;

  const existing = await getCalendarSyncAccount(organizationId);
  if (existing && existing.status === "active") {
    return existing;
  }

  const discovered = await provider.discoverActiveAccount();
  if (!discovered) {
    if (existing) {
      await updateCalendarSyncAccountState(organizationId, {
        status: "needs_reauth",
        lastError: "Nenhuma ligação ativa de Google Calendar encontrada no Composio.",
      });
    }
    return null;
  }

  return upsertCalendarSyncAccount(organizationId, {
    externalAccountId: discovered.externalAccountId,
    displayHandle: discovered.displayHandle,
    selectedCalendarId: existing?.selectedCalendarId ?? "primary",
    selectedCalendarName: existing?.selectedCalendarName ?? discovered.displayHandle,
    status: "active",
    lastError: null,
  });
}

export async function ensureGoogleCalendarWatch(
  organizationId: string,
  provider = getProvider()
): Promise<{ active: boolean; address?: string }> {
  const baseUrl = resolvePublicWebhookBaseUrl();
  if (!baseUrl || !provider.isConfigured()) {
    return { active: false };
  }

  const account = await ensureGoogleCalendarAccount(organizationId, provider);
  if (!account) return { active: false };

  const targetAddress = `${baseUrl}/api/webhooks/google-calendar`;
  const addressChanged = account.watchAddress && account.watchAddress !== targetAddress;

  if (
    account.watchChannelId &&
    !addressChanged &&
    !needsWatchRenewal(account.watchExpiration)
  ) {
    return { active: true, address: targetAddress };
  }

  if (account.watchChannelId && account.watchResourceId) {
    await provider
      .stopWatchChannel({
        accountId: account.externalAccountId,
        channelId: account.watchChannelId,
        resourceId: account.watchResourceId,
      })
      .catch(() => undefined);
  }

  const channelId = randomUUID();
  const rawToken = randomBytes(24).toString("hex");
  const tokenHash = hashWatchToken(rawToken);

  try {
    const watch = await provider.watchEvents({
      accountId: account.externalAccountId,
      calendarId: account.selectedCalendarId || "primary",
      channelId,
      token: rawToken,
      address: targetAddress,
    });

    await updateCalendarSyncAccountState(organizationId, {
      watchChannelId: watch.channelId,
      watchResourceId: watch.resourceId,
      watchTokenHash: tokenHash,
      watchExpiration: watch.expirationIso,
      watchAddress: targetAddress,
    });
    return { active: true, address: targetAddress };
  } catch {
    return { active: false };
  }
}

export async function getCalendarSyncStatus(
  organizationId: string,
  provider = getProvider()
): Promise<CalendarSyncStatusSummary> {
  const configured = provider.isConfigured();
  if (configured) {
    const existing = await getCalendarSyncAccount(organizationId);
    if (!existing) {
      await ensureGoogleCalendarAccount(organizationId, provider).catch(() => null);
    }
  }
  return getCalendarSyncSummary(organizationId, configured);
}

export async function listSelectableGoogleCalendars(
  organizationId: string,
  provider = getProvider()
): Promise<{ ok: boolean; calendars: GoogleCalendarOption[]; error?: string }> {
  try {
    const account = await ensureGoogleCalendarAccount(organizationId, provider);
    if (!account) {
      return {
        ok: false,
        calendars: [],
        error: "Nenhuma conta Google Calendar ligada no Composio.",
      };
    }
    const calendars = await provider.listCalendars(account.externalAccountId);
    return { ok: true, calendars };
  } catch (err) {
    if (err instanceof GoogleCalendarAuthError) {
      await updateCalendarSyncAccountState(organizationId, {
        status: "needs_reauth",
        lastError: err.message,
      }).catch(() => undefined);
    }
    return { ok: false, calendars: [], error: errorMessage(err) };
  }
}

export async function selectTargetGoogleCalendar(
  organizationId: string,
  calendarId: string,
  calendarName: string | null,
  provider = getProvider()
): Promise<{ ok: boolean; error?: string }> {
  const account = await ensureGoogleCalendarAccount(organizationId, provider);
  if (!account) {
    return { ok: false, error: "Conta Google Calendar não ligada." };
  }
  const cleanId = calendarId.trim() || "primary";
  const changed = cleanId !== account.selectedCalendarId;
  if (changed && account.watchChannelId && account.watchResourceId) {
    await provider
      .stopWatchChannel({
        accountId: account.externalAccountId,
        channelId: account.watchChannelId,
        resourceId: account.watchResourceId,
      })
      .catch(() => undefined);
  }
  await updateCalendarSyncAccountState(organizationId, {
    selectedCalendarId: cleanId,
    selectedCalendarName: calendarName ?? cleanId,
    clearSyncToken: changed,
    clearWatch: changed,
    lastError: null,
  });
  if (changed) {
    await ensureGoogleCalendarWatch(organizationId, provider).catch(() => undefined);
  }
  return { ok: true };
}

export async function pushAppointmentToGoogle(
  organizationId: string,
  appointmentId: string,
  provider = getProvider()
): Promise<{ synced: boolean; error?: string }> {
  const appointment = await getAppointmentById(organizationId, appointmentId);
  if (!appointment) return { synced: false, error: "Marcação não encontrada." };

  const existingLink = await getLinkByAppointmentId(organizationId, appointmentId);

  if (!provider.isConfigured()) {
    if (existingLink) {
      await upsertAppointmentCalendarLink(organizationId, {
        appointmentId,
        calendarId: existingLink.calendarId,
        externalEventId: existingLink.externalEventId,
        syncStatus: "pending",
        lastError: "COMPOSIO_API_KEY não configurada.",
      });
    }
    return { synced: false, error: "Integração Composio desativada." };
  }

  let account: CalendarSyncAccountRecord | null = null;
  try {
    account = await ensureGoogleCalendarAccount(organizationId, provider);
  } catch (err) {
    return { synced: false, error: errorMessage(err) };
  }

  if (!account) {
    return { synced: false, error: "Conta Google Calendar não ligada." };
  }

  const targetCalendarId = account.selectedCalendarId || "primary";

  try {
    if (appointment.status === "cancelled") {
      if (existingLink && !existingLink.externalEventId.startsWith("pending-")) {
        await provider.deleteEvent({
          accountId: account.externalAccountId,
          calendarId: existingLink.calendarId,
          eventId: existingLink.externalEventId,
        });
        await upsertAppointmentCalendarLink(organizationId, {
          appointmentId,
          calendarId: existingLink.calendarId,
          externalEventId: existingLink.externalEventId,
          lastSyncedHash: computeAppointmentSyncHash(appointment),
          syncStatus: "synced",
          lastError: null,
          lastSyncedAt: new Date().toISOString(),
        });
      }
      return { synced: true };
    }

    const nextHash = computeAppointmentSyncHash(appointment);
    if (
      existingLink &&
      existingLink.calendarId === targetCalendarId &&
      existingLink.lastSyncedHash === nextHash &&
      existingLink.syncStatus === "synced" &&
      !existingLink.externalEventId.startsWith("pending-")
    ) {
      return { synced: true };
    }

    const payload = buildGoogleEventPayloadFromAppointment(appointment, targetCalendarId);

    let remoteEvent: GoogleCalendarRawEvent;
    if (
      existingLink &&
      existingLink.calendarId === targetCalendarId &&
      !existingLink.externalEventId.startsWith("pending-")
    ) {
      try {
        remoteEvent = await provider.patchEvent({
          accountId: account.externalAccountId,
          calendarId: targetCalendarId,
          eventId: existingLink.externalEventId,
          summary: payload.summary,
          description: payload.description,
          location: payload.location,
          startTime: payload.start_datetime,
          endTime: payload.end_datetime,
          timezone: payload.timezone,
          status: "confirmed",
          colorId: payload.color_id,
          recurrence: payload.recurrence ?? [],
          attendees: payload.attendees ?? [],
          reminders: payload.reminders,
          transparency: payload.transparency,
          visibility: payload.visibility,
          sendUpdates: payload.send_updates,
          extendedPrivateProperties: payload.extended_properties.private,
        });
      } catch (patchErr) {
        const msg = errorMessage(patchErr).toLowerCase();
        if (msg.includes("404") || msg.includes("410")) {
          remoteEvent = await provider.createEvent({
            accountId: account.externalAccountId,
            calendarId: targetCalendarId,
            summary: payload.summary,
            description: payload.description,
            location: payload.location,
            startDatetime: payload.start_datetime,
            endDatetime: payload.end_datetime,
            timezone: payload.timezone,
            colorId: payload.color_id,
            recurrence: payload.recurrence,
            attendees: payload.attendees,
            reminders: payload.reminders,
            transparency: payload.transparency,
            visibility: payload.visibility,
            createMeetingRoom: payload.create_meeting_room,
            sendUpdates: payload.send_updates,
            extendedPrivateProperties: payload.extended_properties.private,
          });
        } else {
          throw patchErr;
        }
      }
    } else {
      remoteEvent = await provider.createEvent({
        accountId: account.externalAccountId,
        calendarId: targetCalendarId,
        summary: payload.summary,
        description: payload.description,
        location: payload.location,
        startDatetime: payload.start_datetime,
        endDatetime: payload.end_datetime,
        timezone: payload.timezone,
        colorId: payload.color_id,
        recurrence: payload.recurrence,
        attendees: payload.attendees,
        reminders: payload.reminders,
        transparency: payload.transparency,
        visibility: payload.visibility,
        createMeetingRoom: payload.create_meeting_room,
        sendUpdates: payload.send_updates,
        extendedPrivateProperties: payload.extended_properties.private,
      });
    }

    if (!remoteEvent.id) {
      throw new Error("O Google Calendar não devolveu um ID de evento.");
    }

    const meetLink = extractMeetLinkFromRawEvent(remoteEvent);
    await upsertAppointmentCalendarLink(organizationId, {
      appointmentId,
      calendarId: targetCalendarId,
      externalEventId: remoteEvent.id,
      externalEtag: remoteEvent.etag ?? null,
      htmlLink: remoteEvent.htmlLink ?? null,
      lastSyncedHash: nextHash,
      syncStatus: "synced",
      lastError: null,
      lastSyncedAt: new Date().toISOString(),
      meetLink: meetLink ?? undefined,
    });

    return { synced: true };
  } catch (err) {
    const msg = errorMessage(err);
    if (err instanceof GoogleCalendarAuthError) {
      await updateCalendarSyncAccountState(organizationId, {
        status: "needs_reauth",
        lastError: msg,
      }).catch(() => undefined);
    }
    await upsertAppointmentCalendarLink(organizationId, {
      appointmentId,
      calendarId: existingLink?.calendarId ?? targetCalendarId,
      externalEventId: existingLink?.externalEventId ?? `pending-${appointmentId}`,
      syncStatus: "error",
      lastError: msg,
    }).catch(() => undefined);
    return { synced: false, error: msg };
  }
}

function validateExternalEventInput(input: ExternalEventInput): {
  title: string;
  startIso: string;
  endIso: string;
  allDay: boolean;
  allDayDate?: { startDate: string; endDate: string };
  attendees: string[];
  recurrenceRule: string | null;
} {
  const title = input.title.trim();
  if (!title) throw new Error("O título do evento é obrigatório.");

  const start = new Date(input.startIso);
  const end = new Date(input.endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new Error("Data ou hora inválida.");
  }
  if (end.getTime() <= start.getTime()) {
    throw new Error("A hora de fim tem de ser posterior à hora de início.");
  }

  let allDayDate: { startDate: string; endDate: string } | undefined;
  if (input.allDay && input.allDayStartDate) {
    const startKey = input.allDayStartDate;
    const endKey =
      input.allDayEndDate && input.allDayEndDate > startKey
        ? input.allDayEndDate
        : civilDateKey(addCivilDays(civilDateFromKey(startKey), 1));
    allDayDate = { startDate: startKey, endDate: endKey };
  }

  return {
    title,
    startIso: start.toISOString(),
    endIso: end.toISOString(),
    allDay: Boolean(input.allDay),
    allDayDate,
    attendees: normalizeAttendeeEmails(input.attendees),
    recurrenceRule: input.recurrenceRule?.trim() || null,
  };
}

export async function createExternalEventWithGoogle(
  organizationId: string,
  input: ExternalEventInput,
  provider = getProvider()
): Promise<{ event: ExternalCalendarEvent; synced: boolean; syncError?: string }> {
  const validated = validateExternalEventInput(input);
  const account = await ensureGoogleCalendarAccount(organizationId, provider).catch(() => null);
  const calendarId = account?.selectedCalendarId ?? "primary";
  const pendingId = `pending-${randomUUID()}`;

  const local = await upsertExternalCalendarEvent(organizationId, {
    syncAccountId: account?.id ?? null,
    calendarId,
    externalEventId: pendingId,
    title: validated.title,
    description: input.description?.trim() || null,
    location: input.location?.trim() || null,
    startTime: validated.startIso,
    endTime: validated.endIso,
    allDay: validated.allDay,
    status: "confirmed",
    syncStatus: "pending",
    colorId: input.colorId ?? null,
    recurrenceRule: validated.recurrenceRule,
    attendees: validated.attendees,
    reminders: input.reminders ?? null,
    transparency: input.transparency ?? "opaque",
    visibility: input.visibility ?? "default",
    createMeetRoom: Boolean(input.createMeetRoom),
  });

  if (!account || !provider.isConfigured()) {
    return {
      event: local,
      synced: false,
      syncError: "Evento guardado no X-Flow. Liga o Google Calendar para sincronizar.",
    };
  }

  try {
    const remote = await provider.createEvent({
      accountId: account.externalAccountId,
      calendarId,
      summary: validated.title,
      description: input.description?.trim() || undefined,
      location: input.location?.trim() || undefined,
      startDatetime: validated.startIso,
      endDatetime: validated.endIso,
      timezone: WORKSHOP_TIME_ZONE,
      allDayDate: validated.allDayDate,
      colorId: input.colorId || undefined,
      recurrence: validated.recurrenceRule ? [validated.recurrenceRule] : undefined,
      attendees: validated.attendees.length > 0 ? validated.attendees : undefined,
      reminders: input.reminders ?? undefined,
      transparency: input.transparency ?? "opaque",
      visibility: input.visibility ?? "default",
      createMeetingRoom: Boolean(input.createMeetRoom),
      sendUpdates: validated.attendees.length > 0 ? "all" : "none",
    });

    if (!remote.id) {
      throw new Error("O Google Calendar não devolveu um ID de evento.");
    }

    const updated = await updateExternalCalendarEventById(organizationId, local.id, {
      externalEventId: remote.id,
      htmlLink: remote.htmlLink ?? null,
      meetLink: extractMeetLinkFromRawEvent(remote),
      externalEtag: remote.etag ?? null,
      syncStatus: "synced",
      lastError: null,
    });

    return { event: updated ?? local, synced: true };
  } catch (err) {
    const msg = errorMessage(err);
    await updateExternalCalendarEventById(organizationId, local.id, {
      syncStatus: "error",
      lastError: msg,
    });
    return { event: { ...local, syncStatus: "error", lastError: msg }, synced: false, syncError: msg };
  }
}

export async function updateExternalEventWithGoogle(
  organizationId: string,
  localEventId: string,
  input: ExternalEventInput,
  provider = getProvider()
): Promise<{ event: ExternalCalendarEvent; synced: boolean; syncError?: string }> {
  const existing = await getExternalCalendarEventById(organizationId, localEventId);
  if (!existing) throw new Error("Evento não encontrado.");

  const validated = validateExternalEventInput(input);
  const local = await updateExternalCalendarEventById(organizationId, localEventId, {
    title: validated.title,
    description: input.description?.trim() || null,
    location: input.location?.trim() || null,
    startTime: validated.startIso,
    endTime: validated.endIso,
    allDay: validated.allDay,
    colorId: input.colorId ?? null,
    recurrenceRule: validated.recurrenceRule,
    attendees: validated.attendees,
    reminders: input.reminders ?? null,
    transparency: input.transparency ?? "opaque",
    visibility: input.visibility ?? "default",
    createMeetRoom: Boolean(input.createMeetRoom),
    syncStatus: "pending",
    lastError: null,
  });
  const current = local ?? existing;

  const account = await ensureGoogleCalendarAccount(organizationId, provider).catch(() => null);
  if (!account || !provider.isConfigured()) {
    return { event: current, synced: false, syncError: "Conta Google Calendar indisponível." };
  }

  try {
    const isPending = current.externalEventId.startsWith("pending-");
    const remote = isPending
      ? await provider.createEvent({
          accountId: account.externalAccountId,
          calendarId: current.calendarId,
          summary: validated.title,
          description: input.description?.trim() || undefined,
          location: input.location?.trim() || undefined,
          startDatetime: validated.startIso,
          endDatetime: validated.endIso,
          timezone: WORKSHOP_TIME_ZONE,
          allDayDate: validated.allDayDate,
          colorId: input.colorId || undefined,
          recurrence: validated.recurrenceRule ? [validated.recurrenceRule] : undefined,
          attendees: validated.attendees.length > 0 ? validated.attendees : undefined,
          reminders: input.reminders ?? undefined,
          transparency: input.transparency ?? "opaque",
          visibility: input.visibility ?? "default",
          createMeetingRoom: Boolean(input.createMeetRoom),
          sendUpdates: validated.attendees.length > 0 ? "all" : "none",
        })
      : await provider.patchEvent({
          accountId: account.externalAccountId,
          calendarId: current.calendarId,
          eventId: current.externalEventId,
          summary: validated.title,
          description: input.description?.trim() || "",
          location: input.location?.trim() || "",
          startTime: validated.allDayDate ? validated.allDayDate.startDate : validated.startIso,
          endTime: validated.allDayDate ? validated.allDayDate.endDate : validated.endIso,
          timezone: validated.allDayDate ? undefined : WORKSHOP_TIME_ZONE,
          colorId: input.colorId || undefined,
          recurrence: validated.recurrenceRule ? [validated.recurrenceRule] : [],
          attendees: validated.attendees,
          reminders: input.reminders ?? undefined,
          transparency: input.transparency ?? "opaque",
          visibility: input.visibility ?? "default",
          sendUpdates: validated.attendees.length > 0 ? "all" : "none",
        });

    const syncedEvent = await updateExternalCalendarEventById(organizationId, current.id, {
      externalEventId: remote.id || current.externalEventId,
      htmlLink: remote.htmlLink ?? current.htmlLink ?? null,
      meetLink: extractMeetLinkFromRawEvent(remote) ?? current.meetLink ?? null,
      externalEtag: remote.etag ?? null,
      syncStatus: "synced",
      lastError: null,
    });
    return { event: syncedEvent ?? current, synced: true };
  } catch (err) {
    const msg = errorMessage(err);
    await updateExternalCalendarEventById(organizationId, current.id, {
      syncStatus: "error",
      lastError: msg,
    });
    return {
      event: { ...current, syncStatus: "error", lastError: msg },
      synced: false,
      syncError: msg,
    };
  }
}

export async function moveExternalEventWithGoogle(
  organizationId: string,
  localEventId: string,
  newStartIso: string,
  newEndIso: string,
  provider = getProvider()
): Promise<{ event: ExternalCalendarEvent; synced: boolean; syncError?: string }> {
  const existing = await getExternalCalendarEventById(organizationId, localEventId);
  if (!existing) throw new Error("Evento não encontrado.");

  return updateExternalEventWithGoogle(
    organizationId,
    localEventId,
    {
      title: existing.title,
      description: existing.description,
      location: existing.location,
      startIso: newStartIso,
      endIso: newEndIso,
      allDay: false,
      colorId: existing.colorId ?? null,
      recurrenceRule: existing.recurrenceRule ?? null,
      attendees: existing.attendees,
      reminders: existing.reminders ?? null,
      transparency: existing.transparency ?? "opaque",
      visibility: existing.visibility ?? "default",
      createMeetRoom: existing.createMeetRoom,
    },
    provider
  );
}

export async function deleteExternalEventWithGoogle(
  organizationId: string,
  localEventId: string,
  provider = getProvider()
): Promise<{ ok: boolean; synced: boolean; syncError?: string }> {
  const existing = await getExternalCalendarEventById(organizationId, localEventId);
  if (!existing) throw new Error("Evento não encontrado.");

  if (existing.externalEventId.startsWith("pending-")) {
    await deleteExternalCalendarEventRow(organizationId, localEventId);
    return { ok: true, synced: true };
  }

  const account = await ensureGoogleCalendarAccount(organizationId, provider).catch(() => null);
  if (!account || !provider.isConfigured()) {
    await updateExternalCalendarEventById(organizationId, localEventId, {
      status: "cancelled",
      syncStatus: "error",
      lastError: "Removido localmente, mas sem ligação Google Calendar para apagar remotamente.",
    });
    return {
      ok: true,
      synced: false,
      syncError: "Removido localmente; sincronização com Google pendente.",
    };
  }

  try {
    await provider.deleteEvent({
      accountId: account.externalAccountId,
      calendarId: existing.calendarId,
      eventId: existing.externalEventId,
    });
    await updateExternalCalendarEventById(organizationId, localEventId, {
      status: "cancelled",
      syncStatus: "synced",
      lastError: null,
    });
    return { ok: true, synced: true };
  } catch (err) {
    const msg = errorMessage(err);
    await updateExternalCalendarEventById(organizationId, localEventId, {
      status: "cancelled",
      syncStatus: "error",
      lastError: msg,
    });
    return { ok: true, synced: false, syncError: msg };
  }
}

export async function convertExternalEventToAppointment(
  organizationId: string,
  localEventId: string,
  appointmentInput: AppointmentInput,
  provider = getProvider()
): Promise<{ appointment: Appointment; synced: boolean; syncError?: string }> {
  const externalEvent = await getExternalCalendarEventById(organizationId, localEventId);
  if (!externalEvent) {
    throw new Error("Evento Google Calendar não encontrado.");
  }

  const mergedNotes =
    appointmentInput.notes?.trim() ||
    [externalEvent.title, externalEvent.description].filter(Boolean).join(" — ") ||
    undefined;

  const appointment = await createAppointment(organizationId, {
    ...appointmentInput,
    notes: mergedNotes,
    location: appointmentInput.location ?? externalEvent.location ?? null,
    colorId: appointmentInput.colorId ?? externalEvent.colorId ?? null,
    recurrenceRule: appointmentInput.recurrenceRule ?? externalEvent.recurrenceRule ?? null,
    attendees: appointmentInput.attendees ?? externalEvent.attendees,
    reminders: appointmentInput.reminders ?? externalEvent.reminders ?? null,
    transparency: appointmentInput.transparency ?? externalEvent.transparency ?? "opaque",
    visibility: appointmentInput.visibility ?? externalEvent.visibility ?? "default",
    createMeetRoom: appointmentInput.createMeetRoom ?? externalEvent.createMeetRoom,
  });

  if (!externalEvent.externalEventId.startsWith("pending-")) {
    await upsertAppointmentCalendarLink(organizationId, {
      appointmentId: appointment.id,
      calendarId: externalEvent.calendarId,
      externalEventId: externalEvent.externalEventId,
      syncStatus: "pending",
    });
  }

  await updateExternalCalendarEventById(organizationId, externalEvent.id, {
    linkedAppointmentId: appointment.id,
    syncStatus: "synced",
    lastError: null,
  });

  const pushResult = await pushAppointmentToGoogle(organizationId, appointment.id, provider);
  const refreshed = (await getAppointmentById(organizationId, appointment.id)) ?? appointment;
  return {
    appointment: refreshed,
    synced: pushResult.synced,
    syncError: pushResult.error,
  };
}

export async function syncGoogleCalendar(
  organizationId: string,
  options: { fullRescan?: boolean; provider?: GoogleCalendarProvider } = {}
): Promise<CalendarSyncReport> {
  const provider = getProvider(options.provider);
  const errors: string[] = [];

  if (!provider.isConfigured()) {
    return {
      ok: false,
      pulled: 0,
      updatedAppointments: 0,
      cancelledAppointments: 0,
      conflicts: 0,
      pushedAppointments: 0,
      pushedExternalEvents: 0,
      errors: ["Integração Google Calendar (COMPOSIO_API_KEY) não configurada."],
    };
  }

  let account: CalendarSyncAccountRecord | null = null;
  try {
    account = await ensureGoogleCalendarAccount(organizationId, provider);
  } catch (err) {
    return {
      ok: false,
      pulled: 0,
      updatedAppointments: 0,
      cancelledAppointments: 0,
      conflicts: 0,
      pushedAppointments: 0,
      pushedExternalEvents: 0,
      errors: [errorMessage(err)],
    };
  }

  if (!account) {
    return {
      ok: false,
      pulled: 0,
      updatedAppointments: 0,
      cancelledAppointments: 0,
      conflicts: 0,
      pushedAppointments: 0,
      pushedExternalEvents: 0,
      errors: ["Nenhuma conta Google Calendar ativa no Composio."],
    };
  }

  const calendarId = account.selectedCalendarId || "primary";
  let pulled = 0;
  let updatedAppointments = 0;
  let cancelledAppointments = 0;
  let conflicts = 0;
  let pushedAppointments = 0;
  let pushedExternalEvents = 0;

  try {
    let syncToken = options.fullRescan ? null : account.syncToken;
    let allEvents: GoogleCalendarRawEvent[] = [];
    let nextSyncToken: string | null = null;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      allEvents = [];
      nextSyncToken = null;
      let pageToken: string | null = null;
      let expired = false;

      const now = Date.now();
      const timeMin = new Date(now - 30 * 86400_000).toISOString();
      const timeMax = new Date(now + 365 * 86400_000).toISOString();

      for (let page = 0; page < 20; page += 1) {
        const res = await provider.listEvents({
          accountId: account.externalAccountId,
          calendarId,
          timeMin: syncToken ? undefined : timeMin,
          timeMax: syncToken ? undefined : timeMax,
          pageToken,
          syncToken,
        });

        if (res.syncTokenExpired) {
          expired = true;
          syncToken = null;
          await updateCalendarSyncAccountState(organizationId, { clearSyncToken: true });
          break;
        }

        allEvents.push(...res.events);
        if (res.nextSyncToken) nextSyncToken = res.nextSyncToken;
        if (!res.nextPageToken) break;
        pageToken = res.nextPageToken;
      }

      if (!expired) break;
    }

    for (const remote of allEvents) {
      if (!remote.id) continue;
      pulled += 1;

      const remoteAttendees = (remote.attendees ?? [])
        .map((a) => a.email)
        .filter((e): e is string => Boolean(e));
      const remoteRecurrence = remote.recurrence?.[0] ?? null;
      const remoteMeetLink = extractMeetLinkFromRawEvent(remote);

      const existingLink = await getLinkByExternalEventId(organizationId, calendarId, remote.id);
      const taggedAppointmentId = extractXflowAppointmentIdFromGoogleEvent(remote);
      const linkedAppointmentId = existingLink?.appointmentId ?? taggedAppointmentId;

      if (linkedAppointmentId) {
        if (existingLink && existingLink.externalEtag && remote.etag === existingLink.externalEtag) {
          continue;
        }
        const bounds = parseGoogleEventDateBounds(remote.start, remote.end);
        const remoteCancelled = remote.status === "cancelled";

        if (!existingLink && taggedAppointmentId) {
          const existsLocally = await getAppointmentById(organizationId, taggedAppointmentId);
          if (existsLocally) {
            await upsertAppointmentCalendarLink(organizationId, {
              appointmentId: taggedAppointmentId,
              calendarId,
              externalEventId: remote.id,
              externalEtag: remote.etag ?? null,
              htmlLink: remote.htmlLink ?? null,
              syncStatus: "synced",
              lastSyncedAt: new Date().toISOString(),
            });
          }
        }

        const outcome = await applyRemoteGoogleChangeToAppointment(organizationId, {
          appointmentId: linkedAppointmentId,
          calendarId,
          externalEventId: remote.id,
          externalEtag: remote.etag ?? null,
          htmlLink: remote.htmlLink ?? null,
          remoteCancelled,
          remoteStartIso: bounds?.startIso,
          remoteEndIso: bounds?.endIso,
          remoteNotes: extractGoogleServiceNotesFromDescription(remote.description),
          remoteLocation: remote.location ?? null,
          remoteColorId: remote.colorId ?? null,
          remoteRecurrenceRule: remoteRecurrence,
          remoteAttendees,
          remoteReminders: remote.reminders ?? null,
          remoteTransparency: remote.transparency ?? "opaque",
          remoteVisibility: remote.visibility ?? "default",
          remoteMeetLink,
        });

        if (outcome === "updated") updatedAppointments += 1;
        else if (outcome === "cancelled") cancelledAppointments += 1;
        else if (outcome === "conflict") conflicts += 1;
        continue;
      }

      if (remote.status === "cancelled") {
        await markExternalEventCancelledByExternalId(organizationId, calendarId, remote.id);
        continue;
      }

      const bounds = parseGoogleEventDateBounds(remote.start, remote.end);
      if (!bounds) continue;

      await upsertExternalCalendarEvent(organizationId, {
        syncAccountId: account.id,
        calendarId,
        externalEventId: remote.id,
        title: remote.summary?.trim() || "Evento sem título",
        description: remote.description ?? null,
        location: remote.location ?? null,
        startTime: bounds.startIso,
        endTime: bounds.endIso,
        allDay: bounds.allDay,
        status: remote.status === "tentative" ? "tentative" : "confirmed",
        htmlLink: remote.htmlLink ?? null,
        externalEtag: remote.etag ?? null,
        externalUpdatedAt: remote.updated ?? null,
        syncStatus: "synced",
        lastError: null,
        colorId: remote.colorId ?? null,
        recurrenceRule: remoteRecurrence,
        attendees: remoteAttendees,
        reminders: remote.reminders ?? null,
        transparency: remote.transparency ?? "opaque",
        visibility: remote.visibility ?? "default",
        meetLink: remoteMeetLink,
        createMeetRoom: Boolean(remoteMeetLink),
      });
    }

    const pendingAppointmentIds = await listPendingAppointmentIdsForPush(
      organizationId,
      calendarId
    );
    for (const apptId of pendingAppointmentIds) {
      const pushRes = await pushAppointmentToGoogle(organizationId, apptId, provider);
      if (pushRes.synced) pushedAppointments += 1;
      else if (pushRes.error) errors.push(pushRes.error);
    }

    const pendingExternal = await listPendingExternalEventsForPush(organizationId, calendarId);
    for (const ext of pendingExternal) {
      try {
        const res = await updateExternalEventWithGoogle(
          organizationId,
          ext.id,
          {
            title: ext.title,
            description: ext.description,
            location: ext.location,
            startIso: ext.startIso,
            endIso: ext.endIso,
            allDay: ext.allDay,
            allDayStartDate: ext.allDay ? ext.date : undefined,
            colorId: ext.colorId ?? null,
            recurrenceRule: ext.recurrenceRule ?? null,
            attendees: ext.attendees,
            reminders: ext.reminders ?? null,
            transparency: ext.transparency ?? "opaque",
            visibility: ext.visibility ?? "default",
            createMeetRoom: ext.createMeetRoom,
          },
          provider
        );
        if (res.synced) pushedExternalEvents += 1;
        else if (res.syncError) errors.push(res.syncError);
      } catch (extErr) {
        errors.push(errorMessage(extErr));
      }
    }

    const watchRes = await ensureGoogleCalendarWatch(organizationId, provider).catch(() => ({
      active: false,
    }));

    const nowIso = new Date().toISOString();
    await updateCalendarSyncAccountState(organizationId, {
      syncToken: nextSyncToken ?? undefined,
      status: "active",
      lastSyncedAt: nowIso,
      lastError: errors[0] ?? null,
    });

    return {
      ok: errors.length === 0,
      pulled,
      updatedAppointments,
      cancelledAppointments,
      conflicts,
      pushedAppointments,
      pushedExternalEvents,
      watchActive: watchRes.active,
      errors,
      lastSyncedAt: nowIso,
    };
  } catch (err) {
    const msg = errorMessage(err);
    await updateCalendarSyncAccountState(organizationId, {
      status: err instanceof GoogleCalendarAuthError ? "needs_reauth" : "active",
      lastError: msg,
    }).catch(() => undefined);

    return {
      ok: false,
      pulled,
      updatedAppointments,
      cancelledAppointments,
      conflicts,
      pushedAppointments,
      pushedExternalEvents,
      errors: [msg, ...errors],
    };
  }
}
