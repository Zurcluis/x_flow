import { createHash, timingSafeEqual } from "node:crypto";
import type { PoolClient } from "pg";
import { workshopDateKey, workshopTime } from "@/domains/calendar/datetime";
import { normalizeAttendeeEmails } from "@/domains/calendar/google-sync";
import type {
  AppointmentStatus,
  CalendarRemindersConfig,
  CalendarSyncAccountRecord,
  CalendarSyncStatusSummary,
  CalendarTransparency,
  CalendarVisibility,
  ExternalCalendarEvent,
  ExternalCalendarSyncStatus,
  GoogleCalendarAccountStatus,
} from "@/domains/calendar/types";
import { getDb, waitForBootstrap } from "@/lib/db";
import { sanitizeHttpUrl } from "@/lib/safe-url";

type Row = Record<string, unknown>;

export interface ExternalCalendarLinkRecord {
  id: string;
  organizationId: string;
  appointmentId: string;
  calendarId: string;
  externalEventId: string;
  externalEtag: string | null;
  htmlLink: string | null;
  lastSyncedHash: string | null;
  syncStatus: ExternalCalendarSyncStatus;
  lastError: string | null;
  lastSyncedAt: string | null;
}

function isoOrNull(value: unknown): string | null {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString();
  const s = String(value).trim();
  return s || null;
}

function iso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : String(value ?? "");
}

export function hashWatchToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

export async function withOrgCalendarTx<T>(
  organizationId: string,
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getDb().connect();
  try {
    await waitForBootstrap(client);
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.current_organization_id', $1, true)", [
      organizationId,
    ]);
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

function mapSyncAccount(row: Row): CalendarSyncAccountRecord {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    provider: "composio",
    externalAccountId: String(row.external_account_id),
    displayHandle: String(row.display_handle),
    selectedCalendarId: String(row.selected_calendar_id || "primary"),
    selectedCalendarName: row.selected_calendar_name ? String(row.selected_calendar_name) : null,
    syncToken: row.sync_token ? String(row.sync_token) : null,
    status: (row.status as GoogleCalendarAccountStatus) ?? "active",
    lastSyncedAt: isoOrNull(row.last_synced_at),
    lastError: row.last_error ? String(row.last_error) : null,
    watchChannelId: row.watch_channel_id ? String(row.watch_channel_id) : null,
    watchResourceId: row.watch_resource_id ? String(row.watch_resource_id) : null,
    watchTokenHash: row.watch_token_hash ? String(row.watch_token_hash) : null,
    watchExpiration: isoOrNull(row.watch_expiration),
    watchAddress: row.watch_address ? String(row.watch_address) : null,
  };
}

function mapLink(row: Row): ExternalCalendarLinkRecord {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    appointmentId: String(row.appointment_id),
    calendarId: String(row.calendar_id),
    externalEventId: String(row.external_event_id),
    externalEtag: row.external_etag ? String(row.external_etag) : null,
    htmlLink: row.html_link ? String(row.html_link) : null,
    lastSyncedHash: row.last_synced_hash ? String(row.last_synced_hash) : null,
    syncStatus: (row.sync_status as ExternalCalendarSyncStatus) ?? "synced",
    lastError: row.last_error ? String(row.last_error) : null,
    lastSyncedAt: isoOrNull(row.last_synced_at),
  };
}

function mapExternalEvent(row: Row): ExternalCalendarEvent {
  const start = new Date(iso(row.start_time));
  const end = new Date(iso(row.end_time));
  const allDay = Boolean(row.all_day);
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    calendarId: String(row.calendar_id),
    externalEventId: String(row.external_event_id),
    title: String(row.title ?? "Evento Google Calendar"),
    description: row.description ? String(row.description) : undefined,
    location: row.location ? String(row.location) : undefined,
    startTime: allDay ? "00:00" : workshopTime(start),
    endTime: allDay ? "23:59" : workshopTime(end),
    date: workshopDateKey(start),
    startIso: start.toISOString(),
    endIso: end.toISOString(),
    allDay,
    status: (row.status as ExternalCalendarEvent["status"]) ?? "confirmed",
    htmlLink: row.html_link ? String(row.html_link) : undefined,
    linkedAppointmentId: row.linked_appointment_id
      ? String(row.linked_appointment_id)
      : undefined,
    syncStatus: (row.sync_status as ExternalCalendarEvent["syncStatus"]) ?? "synced",
    lastError: row.last_error ? String(row.last_error) : undefined,
    colorId: row.color_id ? String(row.color_id) : undefined,
    recurrenceRule: row.recurrence_rule ? String(row.recurrence_rule) : undefined,
    attendees: Array.isArray(row.attendees) ? (row.attendees as string[]) : undefined,
    reminders:
      row.reminders && typeof row.reminders === "object"
        ? (row.reminders as CalendarRemindersConfig)
        : undefined,
    transparency: (row.transparency as CalendarTransparency) ?? "opaque",
    visibility: (row.visibility as CalendarVisibility) ?? "default",
    meetLink: row.meet_link ? String(row.meet_link) : undefined,
    createMeetRoom: Boolean(row.create_meet_room),
  };
}

export async function getCalendarSyncAccount(
  organizationId: string
): Promise<CalendarSyncAccountRecord | null> {
  return withOrgCalendarTx(organizationId, async (client) => {
    const { rows } = await client.query<Row>(
      `SELECT * FROM calendar_sync_accounts
       WHERE organization_id = $1 AND provider = 'composio'
       LIMIT 1`,
      [organizationId]
    );
    return rows[0] ? mapSyncAccount(rows[0]) : null;
  });
}

export async function verifyOrganizationWatchChannel(
  organizationId: string,
  channelId: string,
  rawToken: string
): Promise<boolean> {
  const account = await getCalendarSyncAccount(organizationId);
  if (!account || !account.watchChannelId || !account.watchTokenHash) return false;
  if (account.watchChannelId !== channelId) return false;
  const candidate = Buffer.from(hashWatchToken(rawToken), "utf8");
  const expected = Buffer.from(account.watchTokenHash, "utf8");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

export async function upsertCalendarSyncAccount(
  organizationId: string,
  input: {
    externalAccountId: string;
    displayHandle: string;
    selectedCalendarId?: string;
    selectedCalendarName?: string | null;
    status?: GoogleCalendarAccountStatus;
    lastError?: string | null;
  }
): Promise<CalendarSyncAccountRecord> {
  return withOrgCalendarTx(organizationId, async (client) => {
    const { rows } = await client.query<Row>(
      `INSERT INTO calendar_sync_accounts (
         organization_id, provider, external_account_id, display_handle,
         selected_calendar_id, selected_calendar_name, status, last_error, updated_at
       ) VALUES ($1, 'composio', $2, $3, $4, $5, $6, $7, NOW())
       ON CONFLICT (organization_id, provider) DO UPDATE SET
         external_account_id = EXCLUDED.external_account_id,
         display_handle = EXCLUDED.display_handle,
         status = EXCLUDED.status,
         last_error = EXCLUDED.last_error,
         updated_at = NOW()
       RETURNING *`,
      [
        organizationId,
        input.externalAccountId,
        input.displayHandle,
        input.selectedCalendarId ?? "primary",
        input.selectedCalendarName ?? null,
        input.status ?? "active",
        input.lastError ?? null,
      ]
    );
    return mapSyncAccount(rows[0]);
  });
}

export async function updateCalendarSyncAccountState(
  organizationId: string,
  patch: {
    selectedCalendarId?: string;
    selectedCalendarName?: string | null;
    syncToken?: string | null;
    clearSyncToken?: boolean;
    status?: GoogleCalendarAccountStatus;
    lastSyncedAt?: string;
    lastError?: string | null;
    watchChannelId?: string | null;
    watchResourceId?: string | null;
    watchTokenHash?: string | null;
    watchExpiration?: string | null;
    watchAddress?: string | null;
    clearWatch?: boolean;
  }
): Promise<CalendarSyncAccountRecord | null> {
  return withOrgCalendarTx(organizationId, async (client) => {
    const { rows } = await client.query<Row>(
      `UPDATE calendar_sync_accounts SET
         selected_calendar_id = COALESCE($2, selected_calendar_id),
         selected_calendar_name = CASE WHEN $3::boolean THEN $4 ELSE selected_calendar_name END,
         sync_token = CASE WHEN $5::boolean THEN NULL ELSE COALESCE($6, sync_token) END,
         status = COALESCE($7, status),
         last_synced_at = COALESCE($8::timestamptz, last_synced_at),
         last_error = CASE WHEN $9::boolean THEN $10 ELSE last_error END,
         watch_channel_id = CASE WHEN $11::boolean THEN NULL ELSE COALESCE($12, watch_channel_id) END,
         watch_resource_id = CASE WHEN $11::boolean THEN NULL ELSE COALESCE($13, watch_resource_id) END,
         watch_token_hash = CASE WHEN $11::boolean THEN NULL ELSE COALESCE($14, watch_token_hash) END,
         watch_expiration = CASE WHEN $11::boolean THEN NULL ELSE COALESCE($15::timestamptz, watch_expiration) END,
         watch_address = CASE WHEN $11::boolean THEN NULL ELSE COALESCE($16, watch_address) END,
         updated_at = NOW()
       WHERE organization_id = $1 AND provider = 'composio'
       RETURNING *`,
      [
        organizationId,
        patch.selectedCalendarId ?? null,
        patch.selectedCalendarName !== undefined,
        patch.selectedCalendarName ?? null,
        Boolean(patch.clearSyncToken),
        patch.syncToken ?? null,
        patch.status ?? null,
        patch.lastSyncedAt ?? null,
        patch.lastError !== undefined,
        patch.lastError ?? null,
        Boolean(patch.clearWatch),
        patch.watchChannelId ?? null,
        patch.watchResourceId ?? null,
        patch.watchTokenHash ?? null,
        patch.watchExpiration ?? null,
        patch.watchAddress ?? null,
      ]
    );
    return rows[0] ? mapSyncAccount(rows[0]) : null;
  });
}

export async function getLinkByAppointmentId(
  organizationId: string,
  appointmentId: string
): Promise<ExternalCalendarLinkRecord | null> {
  return withOrgCalendarTx(organizationId, async (client) => {
    const { rows } = await client.query<Row>(
      `SELECT * FROM external_calendar_links
       WHERE organization_id = $1 AND appointment_id = $2
       LIMIT 1`,
      [organizationId, appointmentId]
    );
    return rows[0] ? mapLink(rows[0]) : null;
  });
}

export async function getLinkByExternalEventId(
  organizationId: string,
  calendarId: string,
  externalEventId: string
): Promise<ExternalCalendarLinkRecord | null> {
  return withOrgCalendarTx(organizationId, async (client) => {
    const { rows } = await client.query<Row>(
      `SELECT * FROM external_calendar_links
       WHERE organization_id = $1 AND calendar_id = $2 AND external_event_id = $3
       LIMIT 1`,
      [organizationId, calendarId, externalEventId]
    );
    return rows[0] ? mapLink(rows[0]) : null;
  });
}

export async function upsertAppointmentCalendarLink(
  organizationId: string,
  input: {
    appointmentId: string;
    calendarId: string;
    externalEventId: string;
    externalEtag?: string | null;
    htmlLink?: string | null;
    lastSyncedHash?: string | null;
    syncStatus: ExternalCalendarSyncStatus;
    lastError?: string | null;
    lastSyncedAt?: string | null;
    meetLink?: string | null;
  }
): Promise<ExternalCalendarLinkRecord> {
  const safeHtmlLink = sanitizeHttpUrl(input.htmlLink, { httpsOnly: true });
  const safeMeetLink =
    input.meetLink !== undefined ? sanitizeHttpUrl(input.meetLink, { httpsOnly: true }) : undefined;
  return withOrgCalendarTx(organizationId, async (client) => {
    if (safeMeetLink !== undefined) {
      await client.query(
        `UPDATE appointments SET meet_link = $3, updated_at = NOW()
         WHERE id = $1 AND organization_id = $2`,
        [input.appointmentId, organizationId, safeMeetLink]
      );
    }
    const { rows } = await client.query<Row>(
      `INSERT INTO external_calendar_links (
         organization_id, appointment_id, provider, calendar_id, external_event_id,
         external_etag, html_link, last_synced_hash, sync_status, last_error, last_synced_at, updated_at
       ) VALUES ($1, $2, 'composio_google', $3, $4, $5, $6, $7, $8, $9, $10::timestamptz, NOW())
       ON CONFLICT (organization_id, appointment_id) DO UPDATE SET
         calendar_id = EXCLUDED.calendar_id,
         external_event_id = EXCLUDED.external_event_id,
         external_etag = COALESCE(EXCLUDED.external_etag, external_calendar_links.external_etag),
         html_link = COALESCE(EXCLUDED.html_link, external_calendar_links.html_link),
         last_synced_hash = COALESCE(EXCLUDED.last_synced_hash, external_calendar_links.last_synced_hash),
         sync_status = EXCLUDED.sync_status,
         last_error = EXCLUDED.last_error,
         last_synced_at = COALESCE(EXCLUDED.last_synced_at, external_calendar_links.last_synced_at),
         updated_at = NOW()
       RETURNING *`,
      [
        organizationId,
        input.appointmentId,
        input.calendarId,
        input.externalEventId,
        input.externalEtag ?? null,
        safeHtmlLink,
        input.lastSyncedHash ?? null,
        input.syncStatus,
        input.lastError ?? null,
        input.lastSyncedAt ?? null,
      ]
    );
    return mapLink(rows[0]);
  });
}

export async function listExternalCalendarEventsBetween(
  organizationId: string,
  start: Date,
  end: Date
): Promise<ExternalCalendarEvent[]> {
  return withOrgCalendarTx(organizationId, async (client) => {
    const { rows } = await client.query<Row>(
      `SELECT * FROM external_calendar_events
       WHERE organization_id = $1
         AND status <> 'cancelled'
         AND linked_appointment_id IS NULL
         AND end_time > $2::timestamptz
         AND start_time < $3::timestamptz
       ORDER BY start_time ASC`,
      [organizationId, start.toISOString(), end.toISOString()]
    );
    return rows.map(mapExternalEvent);
  });
}

export async function listPendingExternalEventsForPush(
  organizationId: string,
  calendarId: string
): Promise<ExternalCalendarEvent[]> {
  return withOrgCalendarTx(organizationId, async (client) => {
    const { rows } = await client.query<Row>(
      `SELECT * FROM external_calendar_events
       WHERE organization_id = $1
         AND calendar_id = $2
         AND linked_appointment_id IS NULL
         AND status <> 'cancelled'
         AND sync_status IN ('pending', 'error')
       ORDER BY start_time ASC
       LIMIT 30`,
      [organizationId, calendarId]
    );
    return rows.map(mapExternalEvent);
  });
}

export async function getExternalCalendarEventById(
  organizationId: string,
  id: string
): Promise<ExternalCalendarEvent | null> {
  return withOrgCalendarTx(organizationId, async (client) => {
    const { rows } = await client.query<Row>(
      `SELECT * FROM external_calendar_events
       WHERE organization_id = $1 AND id = $2
       LIMIT 1`,
      [organizationId, id]
    );
    return rows[0] ? mapExternalEvent(rows[0]) : null;
  });
}

export async function upsertExternalCalendarEvent(
  organizationId: string,
  input: {
    syncAccountId?: string | null;
    calendarId: string;
    externalEventId: string;
    title: string;
    description?: string | null;
    location?: string | null;
    startTime: string;
    endTime: string;
    allDay: boolean;
    status: "confirmed" | "tentative" | "cancelled";
    htmlLink?: string | null;
    externalEtag?: string | null;
    externalUpdatedAt?: string | null;
    linkedAppointmentId?: string | null;
    syncStatus?: "synced" | "pending" | "error";
    lastError?: string | null;
    colorId?: string | null;
    recurrenceRule?: string | null;
    attendees?: string[];
    reminders?: CalendarRemindersConfig | null;
    transparency?: CalendarTransparency;
    visibility?: CalendarVisibility;
    meetLink?: string | null;
    createMeetRoom?: boolean;
  }
): Promise<ExternalCalendarEvent> {
  const safeHtmlLink = sanitizeHttpUrl(input.htmlLink, { httpsOnly: true });
  const safeMeetLink = sanitizeHttpUrl(input.meetLink, { httpsOnly: true });
  const attendees = normalizeAttendeeEmails(input.attendees);
  return withOrgCalendarTx(organizationId, async (client) => {
    const { rows } = await client.query<Row>(
      `INSERT INTO external_calendar_events (
         organization_id, sync_account_id, calendar_id, external_event_id,
         title, description, location, start_time, end_time, all_day,
         status, html_link, external_etag, external_updated_at,
         linked_appointment_id, sync_status, last_error,
         color_id, recurrence_rule, attendees, reminders, transparency, visibility, meet_link, create_meet_room,
         updated_at
       ) VALUES (
         $1, $2, $3, $4,
         $5, $6, $7, $8::timestamptz, $9::timestamptz, $10,
         $11, $12, $13, $14::timestamptz,
         $15, $16, $17,
         $18, $19, $20::jsonb, $21::jsonb, $22, $23, $24, $25,
         NOW()
       )
       ON CONFLICT (organization_id, calendar_id, external_event_id) DO UPDATE SET
         sync_account_id = COALESCE(EXCLUDED.sync_account_id, external_calendar_events.sync_account_id),
         title = EXCLUDED.title,
         description = EXCLUDED.description,
         location = EXCLUDED.location,
         start_time = EXCLUDED.start_time,
         end_time = EXCLUDED.end_time,
         all_day = EXCLUDED.all_day,
         status = EXCLUDED.status,
         html_link = COALESCE(EXCLUDED.html_link, external_calendar_events.html_link),
         external_etag = COALESCE(EXCLUDED.external_etag, external_calendar_events.external_etag),
         external_updated_at = COALESCE(EXCLUDED.external_updated_at, external_calendar_events.external_updated_at),
         linked_appointment_id = COALESCE(EXCLUDED.linked_appointment_id, external_calendar_events.linked_appointment_id),
         sync_status = EXCLUDED.sync_status,
         last_error = EXCLUDED.last_error,
         color_id = COALESCE(EXCLUDED.color_id, external_calendar_events.color_id),
         recurrence_rule = COALESCE(EXCLUDED.recurrence_rule, external_calendar_events.recurrence_rule),
         attendees = EXCLUDED.attendees,
         reminders = COALESCE(EXCLUDED.reminders, external_calendar_events.reminders),
         transparency = EXCLUDED.transparency,
         visibility = EXCLUDED.visibility,
         meet_link = COALESCE(EXCLUDED.meet_link, external_calendar_events.meet_link),
         create_meet_room = EXCLUDED.create_meet_room,
         updated_at = NOW()
       RETURNING *`,
      [
        organizationId,
        input.syncAccountId ?? null,
        input.calendarId,
        input.externalEventId,
        input.title.trim() || "Evento Google Calendar",
        input.description ?? null,
        input.location ?? null,
        input.startTime,
        input.endTime,
        input.allDay,
        input.status,
        safeHtmlLink,
        input.externalEtag ?? null,
        input.externalUpdatedAt ?? null,
        input.linkedAppointmentId ?? null,
        input.syncStatus ?? "synced",
        input.lastError ?? null,
        input.colorId?.trim() || null,
        input.recurrenceRule?.trim() || null,
        JSON.stringify(attendees),
        input.reminders ? JSON.stringify(input.reminders) : null,
        input.transparency ?? "opaque",
        input.visibility ?? "default",
        safeMeetLink,
        Boolean(input.createMeetRoom),
      ]
    );
    return mapExternalEvent(rows[0]);
  });
}

export async function updateExternalCalendarEventById(
  organizationId: string,
  id: string,
  patch: {
    externalEventId?: string;
    title?: string;
    description?: string | null;
    location?: string | null;
    startTime?: string;
    endTime?: string;
    allDay?: boolean;
    status?: "confirmed" | "tentative" | "cancelled";
    htmlLink?: string | null;
    externalEtag?: string | null;
    linkedAppointmentId?: string | null;
    syncStatus?: "synced" | "pending" | "error";
    lastError?: string | null;
    colorId?: string | null;
    recurrenceRule?: string | null;
    attendees?: string[];
    reminders?: CalendarRemindersConfig | null;
    transparency?: CalendarTransparency;
    visibility?: CalendarVisibility;
    meetLink?: string | null;
    createMeetRoom?: boolean;
  }
): Promise<ExternalCalendarEvent | null> {
  const safeHtmlLink =
    patch.htmlLink !== undefined ? sanitizeHttpUrl(patch.htmlLink, { httpsOnly: true }) : undefined;
  const safeMeetLink =
    patch.meetLink !== undefined ? sanitizeHttpUrl(patch.meetLink, { httpsOnly: true }) : undefined;
  const attendeesJson =
    patch.attendees !== undefined ? JSON.stringify(normalizeAttendeeEmails(patch.attendees)) : null;

  return withOrgCalendarTx(organizationId, async (client) => {
    const { rows } = await client.query<Row>(
      `UPDATE external_calendar_events SET
         external_event_id = COALESCE($3, external_event_id),
         title = COALESCE($4, title),
         description = CASE WHEN $5::boolean THEN $6 ELSE description END,
         location = CASE WHEN $7::boolean THEN $8 ELSE location END,
         start_time = COALESCE($9::timestamptz, start_time),
         end_time = COALESCE($10::timestamptz, end_time),
         all_day = COALESCE($11, all_day),
         status = COALESCE($12, status),
         html_link = CASE WHEN $13::boolean THEN $14 ELSE html_link END,
         external_etag = COALESCE($15, external_etag),
         linked_appointment_id = CASE WHEN $16::boolean THEN $17 ELSE linked_appointment_id END,
         sync_status = COALESCE($18, sync_status),
         last_error = CASE WHEN $19::boolean THEN $20 ELSE last_error END,
         color_id = CASE WHEN $21::boolean THEN $22 ELSE color_id END,
         recurrence_rule = CASE WHEN $23::boolean THEN $24 ELSE recurrence_rule END,
         attendees = COALESCE($25::jsonb, attendees),
         reminders = CASE WHEN $26::boolean THEN $27::jsonb ELSE reminders END,
         transparency = COALESCE($28, transparency),
         visibility = COALESCE($29, visibility),
         meet_link = CASE WHEN $30::boolean THEN $31 ELSE meet_link END,
         create_meet_room = COALESCE($32, create_meet_room),
         updated_at = NOW()
       WHERE organization_id = $1 AND id = $2
       RETURNING *`,
      [
        organizationId,
        id,
        patch.externalEventId ?? null,
        patch.title ?? null,
        patch.description !== undefined,
        patch.description ?? null,
        patch.location !== undefined,
        patch.location ?? null,
        patch.startTime ?? null,
        patch.endTime ?? null,
        patch.allDay ?? null,
        patch.status ?? null,
        safeHtmlLink !== undefined,
        safeHtmlLink ?? null,
        patch.externalEtag ?? null,
        patch.linkedAppointmentId !== undefined,
        patch.linkedAppointmentId ?? null,
        patch.syncStatus ?? null,
        patch.lastError !== undefined,
        patch.lastError ?? null,
        patch.colorId !== undefined,
        patch.colorId ?? null,
        patch.recurrenceRule !== undefined,
        patch.recurrenceRule ?? null,
        attendeesJson,
        patch.reminders !== undefined,
        patch.reminders ? JSON.stringify(patch.reminders) : null,
        patch.transparency ?? null,
        patch.visibility ?? null,
        safeMeetLink !== undefined,
        safeMeetLink ?? null,
        patch.createMeetRoom ?? null,
      ]
    );
    return rows[0] ? mapExternalEvent(rows[0]) : null;
  });
}

export async function markExternalEventCancelledByExternalId(
  organizationId: string,
  calendarId: string,
  externalEventId: string
): Promise<void> {
  await withOrgCalendarTx(organizationId, async (client) => {
    await client.query(
      `UPDATE external_calendar_events
       SET status = 'cancelled', sync_status = 'synced', last_error = NULL, updated_at = NOW()
       WHERE organization_id = $1 AND calendar_id = $2 AND external_event_id = $3`,
      [organizationId, calendarId, externalEventId]
    );
  });
}

export async function deleteExternalCalendarEventRow(
  organizationId: string,
  id: string
): Promise<void> {
  await withOrgCalendarTx(organizationId, async (client) => {
    await client.query(
      `DELETE FROM external_calendar_events WHERE organization_id = $1 AND id = $2`,
      [organizationId, id]
    );
  });
}

export async function listPendingAppointmentIdsForPush(
  organizationId: string,
  calendarId: string
): Promise<string[]> {
  return withOrgCalendarTx(organizationId, async (client) => {
    const { rows } = await client.query<{ id: string }>(
      `SELECT a.id
       FROM appointments a
       LEFT JOIN external_calendar_links l
         ON l.appointment_id = a.id AND l.organization_id = a.organization_id
       WHERE a.organization_id = $1
         AND (
           (l.id IS NULL AND a.status <> 'cancelled' AND a.start_time >= NOW() - INTERVAL '30 days')
           OR l.sync_status IN ('pending', 'error')
           OR (l.calendar_id IS NOT NULL AND l.calendar_id <> $2 AND a.status <> 'cancelled')
         )
       ORDER BY a.start_time ASC
       LIMIT 40`,
      [organizationId, calendarId]
    );
    return rows.map((r) => String(r.id));
  });
}

export async function applyRemoteGoogleChangeToAppointment(
  organizationId: string,
  params: {
    appointmentId: string;
    calendarId: string;
    externalEventId: string;
    externalEtag: string | null;
    htmlLink: string | null;
    remoteCancelled: boolean;
    remoteStartIso?: string;
    remoteEndIso?: string;
    remoteNotes?: string | null;
    remoteLocation?: string | null;
    remoteColorId?: string | null;
    remoteRecurrenceRule?: string | null;
    remoteAttendees?: string[];
    remoteReminders?: CalendarRemindersConfig | null;
    remoteTransparency?: CalendarTransparency;
    remoteVisibility?: CalendarVisibility;
    remoteMeetLink?: string | null;
  }
): Promise<"unchanged" | "updated" | "cancelled" | "conflict" | "missing"> {
  const safeHtmlLink = sanitizeHttpUrl(params.htmlLink, { httpsOnly: true });
  const safeMeetLink =
    params.remoteMeetLink !== undefined
      ? sanitizeHttpUrl(params.remoteMeetLink, { httpsOnly: true })
      : undefined;

  return withOrgCalendarTx(organizationId, async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [organizationId]);

    const { rows } = await client.query<Row>(
      `SELECT a.*, b.name AS bay_name
       FROM appointments a
       LEFT JOIN bays b ON b.id = a.bay_id
       WHERE a.id = $1 AND a.organization_id = $2
       LIMIT 1`,
      [params.appointmentId, organizationId]
    );

    const appt = rows[0];
    if (!appt) return "missing";

    const currentStatus = String(appt.status) as AppointmentStatus;
    if (params.remoteCancelled) {
      if (currentStatus !== "cancelled") {
        await client.query(
          `UPDATE appointments SET status = 'cancelled', updated_at = NOW()
           WHERE id = $1 AND organization_id = $2`,
          [params.appointmentId, organizationId]
        );
      }
      await client.query(
        `UPDATE external_calendar_links
         SET external_etag = COALESCE($3, external_etag),
             html_link = COALESCE($4, html_link),
             sync_status = 'synced',
             last_error = NULL,
             last_synced_at = NOW(),
             updated_at = NOW()
         WHERE organization_id = $1 AND appointment_id = $2`,
        [organizationId, params.appointmentId, params.externalEtag, safeHtmlLink]
      );
      return currentStatus === "cancelled" ? "unchanged" : "cancelled";
    }

    if (!params.remoteStartIso || !params.remoteEndIso) {
      return "unchanged";
    }

    const currentStartMs = new Date(iso(appt.start_time)).getTime();
    const currentEndMs = new Date(iso(appt.end_time)).getTime();
    const remoteStartMs = new Date(params.remoteStartIso).getTime();
    const remoteEndMs = new Date(params.remoteEndIso).getTime();

    const timesChanged =
      Math.abs(currentStartMs - remoteStartMs) > 60_000 ||
      Math.abs(currentEndMs - remoteEndMs) > 60_000;
    const currentNotes = (appt.notes as string | null) ?? null;
    const notesChanged =
      params.remoteNotes !== undefined &&
      params.remoteNotes !== null &&
      params.remoteNotes !== currentNotes;

    const metaChanged =
      (params.remoteColorId !== undefined &&
        (params.remoteColorId ?? null) !== ((appt.color_id as string | null) ?? null)) ||
      (params.remoteLocation !== undefined &&
        (params.remoteLocation ?? null) !== ((appt.location as string | null) ?? null)) ||
      (safeMeetLink !== undefined && safeMeetLink !== ((appt.meet_link as string | null) ?? null));

    if (!timesChanged && !notesChanged && !metaChanged) {
      await client.query(
        `UPDATE external_calendar_links
         SET external_etag = COALESCE($3, external_etag),
             html_link = COALESCE($4, html_link),
             sync_status = 'synced',
             last_error = NULL,
             last_synced_at = NOW(),
             updated_at = NOW()
         WHERE organization_id = $1 AND appointment_id = $2`,
        [organizationId, params.appointmentId, params.externalEtag, safeHtmlLink]
      );
      return "unchanged";
    }

    if (timesChanged && currentStatus !== "cancelled") {
      const { rows: conflicts } = await client.query<Row>(
        `SELECT a.id, v.plate_display, b.name AS bay_name
         FROM appointments a
         LEFT JOIN vehicles v ON v.id = a.vehicle_id
         LEFT JOIN bays b ON b.id = a.bay_id
         WHERE a.organization_id = $1
           AND a.status <> 'cancelled'
           AND a.id <> $2
           AND a.start_time < $4::timestamptz
           AND a.end_time > $3::timestamptz
           AND (($5::uuid IS NOT NULL AND a.bay_id = $5::uuid) OR a.technician_id = $6 OR ($7::uuid IS NOT NULL AND a.vehicle_id = $7::uuid))`,
        [
          organizationId,
          params.appointmentId,
          params.remoteStartIso,
          params.remoteEndIso,
          appt.bay_id ? String(appt.bay_id) : null,
          appt.technician_id ? String(appt.technician_id) : null,
          appt.vehicle_id ? String(appt.vehicle_id) : null,
        ]
      );

      if (conflicts.length > 0) {
        const desc = conflicts
          .slice(0, 2)
          .map((c) => `${c.plate_display ? `${c.plate_display} ` : ""}(${c.bay_name})`)
          .join(", ");
        await client.query(
          `UPDATE external_calendar_links
           SET sync_status = 'conflict',
               last_error = $3,
               external_etag = COALESCE($4, external_etag),
               updated_at = NOW()
           WHERE organization_id = $1 AND appointment_id = $2`,
          [
            organizationId,
            params.appointmentId,
            `Alteração no Google Calendar gera conflito na oficina com ${desc}.`,
            params.externalEtag,
          ]
        );
        return "conflict";
      }
    }

    const nextHours =
      Math.round(Math.max(0.5, (remoteEndMs - remoteStartMs) / 3600_000) * 100) / 100;

    await client.query(
      `UPDATE appointments
       SET start_time = $3::timestamptz,
           end_time = $4::timestamptz,
           estimated_hours = $5,
           notes = COALESCE($6, notes),
           location = CASE WHEN $7::boolean THEN $8 ELSE location END,
           color_id = CASE WHEN $9::boolean THEN $10 ELSE color_id END,
           recurrence_rule = CASE WHEN $11::boolean THEN $12 ELSE recurrence_rule END,
           attendees = COALESCE($13::jsonb, attendees),
           reminders = CASE WHEN $14::boolean THEN $15::jsonb ELSE reminders END,
           transparency = COALESCE($16, transparency),
           visibility = COALESCE($17, visibility),
           meet_link = CASE WHEN $18::boolean THEN $19 ELSE meet_link END,
           updated_at = NOW()
       WHERE id = $1 AND organization_id = $2`,
      [
        params.appointmentId,
        organizationId,
        params.remoteStartIso,
        params.remoteEndIso,
        nextHours,
        notesChanged ? params.remoteNotes : null,
        params.remoteLocation !== undefined,
        params.remoteLocation ?? null,
        params.remoteColorId !== undefined,
        params.remoteColorId ?? null,
        params.remoteRecurrenceRule !== undefined,
        params.remoteRecurrenceRule ?? null,
        params.remoteAttendees !== undefined
          ? JSON.stringify(normalizeAttendeeEmails(params.remoteAttendees))
          : null,
        params.remoteReminders !== undefined,
        params.remoteReminders ? JSON.stringify(params.remoteReminders) : null,
        params.remoteTransparency ?? null,
        params.remoteVisibility ?? null,
        safeMeetLink !== undefined,
        safeMeetLink ?? null,
      ]
    );

    await client.query(
      `UPDATE external_calendar_links
       SET external_etag = COALESCE($3, external_etag),
           html_link = COALESCE($4, html_link),
           sync_status = 'synced',
           last_error = NULL,
           last_synced_at = NOW(),
           updated_at = NOW()
       WHERE organization_id = $1 AND appointment_id = $2`,
      [organizationId, params.appointmentId, params.externalEtag, safeHtmlLink]
    );

    return "updated";
  });
}

export async function getCalendarSyncSummary(
  organizationId: string,
  configured: boolean
): Promise<CalendarSyncStatusSummary> {
  return withOrgCalendarTx(organizationId, async (client) => {
    const [accountRes, linkCountsRes, eventCountsRes] = await Promise.all([
      client.query<Row>(
        `SELECT * FROM calendar_sync_accounts
         WHERE organization_id = $1 AND provider = 'composio'
         LIMIT 1`,
        [organizationId]
      ),
      client.query<{ sync_status: string; cnt: number }>(
        `SELECT sync_status, count(*)::int AS cnt
         FROM external_calendar_links
         WHERE organization_id = $1
         GROUP BY sync_status`,
        [organizationId]
      ),
      client.query<{ sync_status: string; cnt: number }>(
        `SELECT sync_status, count(*)::int AS cnt
         FROM external_calendar_events
         WHERE organization_id = $1 AND status <> 'cancelled' AND linked_appointment_id IS NULL
         GROUP BY sync_status`,
        [organizationId]
      ),
    ]);

    let pendingCount = 0;
    let errorCount = 0;
    let conflictCount = 0;

    for (const row of linkCountsRes.rows) {
      if (row.sync_status === "pending") pendingCount += row.cnt;
      else if (row.sync_status === "error") errorCount += row.cnt;
      else if (row.sync_status === "conflict") conflictCount += row.cnt;
    }
    for (const row of eventCountsRes.rows) {
      if (row.sync_status === "pending") pendingCount += row.cnt;
      else if (row.sync_status === "error") errorCount += row.cnt;
    }

    const account = accountRes.rows[0] ? mapSyncAccount(accountRes.rows[0]) : null;
    if (!account) {
      return {
        configured,
        connected: false,
        status: "disconnected",
        selectedCalendarId: "primary",
        watchActive: false,
        pendingCount,
        errorCount,
        conflictCount,
      };
    }

    const watchActive = Boolean(
      account.watchChannelId &&
        account.watchExpiration &&
        new Date(account.watchExpiration).getTime() > Date.now()
    );

    return {
      configured,
      connected: account.status === "active",
      status: account.status,
      accountEmail: account.displayHandle,
      externalAccountId: account.externalAccountId,
      selectedCalendarId: account.selectedCalendarId,
      selectedCalendarName: account.selectedCalendarName ?? account.displayHandle,
      lastSyncedAt: account.lastSyncedAt ?? undefined,
      lastError: account.lastError ?? undefined,
      watchActive,
      watchExpiration: account.watchExpiration ?? undefined,
      pendingCount,
      errorCount,
      conflictCount,
    };
  });
}
