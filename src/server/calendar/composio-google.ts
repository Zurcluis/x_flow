import {
  isSyncTokenExpiredError,
  isWritableCalendarRole,
} from "@/domains/calendar/google-sync";
import type {
  CalendarRemindersConfig,
  CalendarTransparency,
  CalendarVisibility,
  GoogleCalendarOption,
} from "@/domains/calendar/types";
import { parseMcpSsePayload } from "@/server/inbox/providers/composio";

const COMPOSIO_MCP_URL = "https://connect.composio.dev/mcp";
const REQUEST_TIMEOUT_MS = 25_000;

export class GoogleCalendarAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GoogleCalendarAuthError";
  }
}

export class GoogleCalendarUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GoogleCalendarUnavailableError";
  }
}

export interface GoogleCalendarRawEvent {
  id: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  hangoutLink?: string;
  conferenceData?: { entryPoints?: Array<{ entryPointType?: string; uri?: string }> };
  colorId?: string;
  recurrence?: string[];
  attendees?: Array<{ email?: string; self?: boolean; responseStatus?: string }>;
  reminders?: CalendarRemindersConfig;
  transparency?: CalendarTransparency;
  visibility?: CalendarVisibility;
  etag?: string;
  updated?: string;
  start?: { dateTime?: string; date?: string; timeZone?: string };
  end?: { dateTime?: string; date?: string; timeZone?: string };
  extendedProperties?: { private?: Record<string, string>; shared?: Record<string, string> };
}

export interface GoogleCalendarEventsListResult {
  events: GoogleCalendarRawEvent[];
  nextPageToken: string | null;
  nextSyncToken: string | null;
  syncTokenExpired: boolean;
}

export interface DiscoveredGoogleCalendarAccount {
  externalAccountId: string;
  displayHandle: string;
}

export interface WatchChannelResult {
  channelId: string;
  resourceId: string;
  expirationIso: string;
}

export interface GoogleCalendarProvider {
  isConfigured(): boolean;
  discoverActiveAccount(): Promise<DiscoveredGoogleCalendarAccount | null>;
  listCalendars(accountId: string): Promise<GoogleCalendarOption[]>;
  listEvents(params: {
    accountId: string;
    calendarId: string;
    timeMin?: string;
    timeMax?: string;
    pageToken?: string | null;
    syncToken?: string | null;
  }): Promise<GoogleCalendarEventsListResult>;
  createEvent(params: {
    accountId: string;
    calendarId: string;
    summary: string;
    description?: string;
    location?: string;
    startDatetime: string;
    endDatetime: string;
    timezone: string;
    allDayDate?: { startDate: string; endDate: string };
    colorId?: string;
    recurrence?: string[];
    attendees?: string[];
    reminders?: CalendarRemindersConfig;
    transparency?: CalendarTransparency;
    visibility?: CalendarVisibility;
    createMeetingRoom?: boolean;
    sendUpdates?: "all" | "none";
    extendedPrivateProperties?: Record<string, string>;
  }): Promise<GoogleCalendarRawEvent>;
  patchEvent(params: {
    accountId: string;
    calendarId: string;
    eventId: string;
    summary?: string;
    description?: string;
    location?: string;
    startTime?: string;
    endTime?: string;
    timezone?: string;
    status?: "confirmed" | "tentative" | "cancelled";
    colorId?: string;
    recurrence?: string[];
    attendees?: string[];
    reminders?: CalendarRemindersConfig;
    transparency?: CalendarTransparency;
    visibility?: CalendarVisibility;
    sendUpdates?: "all" | "none";
    extendedPrivateProperties?: Record<string, string>;
  }): Promise<GoogleCalendarRawEvent>;
  deleteEvent(params: {
    accountId: string;
    calendarId: string;
    eventId: string;
  }): Promise<void>;
  watchEvents(params: {
    accountId: string;
    calendarId: string;
    channelId: string;
    token: string;
    address: string;
  }): Promise<WatchChannelResult>;
  stopWatchChannel(params: {
    accountId: string;
    channelId: string;
    resourceId: string;
  }): Promise<void>;
}

function isAuthErrorMessage(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("401") ||
    lower.includes("403") ||
    lower.includes("access_token_scope_insufficient") ||
    lower.includes("insufficientpermissions") ||
    lower.includes("invalid oauth") ||
    lower.includes("token has been expired") ||
    lower.includes("revoked")
  );
}

function unwrapToolResult(payload: Record<string, unknown>): {
  successful: boolean;
  data: Record<string, unknown>;
  error?: string;
} {
  const dataRoot = (payload.data ?? {}) as Record<string, unknown>;
  const results = Array.isArray(dataRoot.results)
    ? (dataRoot.results as Array<Record<string, unknown>>)
    : [];
  const first = results[0];

  if (!first) {
    const topErr =
      typeof payload.error === "string" ? payload.error : "Sem resposta do Google Calendar.";
    if (isAuthErrorMessage(topErr)) throw new GoogleCalendarAuthError(topErr);
    throw new GoogleCalendarUnavailableError(topErr);
  }

  const response = (first.response ?? {}) as Record<string, unknown>;
  const topError = typeof first.error === "string" ? first.error : undefined;
  const innerError = typeof response.error === "string" ? response.error : undefined;
  const errMsg = innerError || topError;
  const isSuccess = response.successful === true && first.error == null;

  if (!isSuccess && errMsg && isAuthErrorMessage(errMsg)) {
    throw new GoogleCalendarAuthError(errMsg);
  }

  const rawData = (response.data ?? response.data_preview ?? {}) as Record<string, unknown>;
  return { successful: isSuccess, data: rawData, error: errMsg };
}

function unwrapEventPayload(data: Record<string, unknown>): GoogleCalendarRawEvent {
  const nested =
    (data.response_data as Record<string, unknown> | undefined) ??
    (data.event as Record<string, unknown> | undefined) ??
    data;
  return nested as unknown as GoogleCalendarRawEvent;
}

export function extractMeetLinkFromRawEvent(raw: GoogleCalendarRawEvent): string | null {
  if (raw.hangoutLink) return raw.hangoutLink;
  const videoEntry = raw.conferenceData?.entryPoints?.find(
    (e) => e.entryPointType === "video" && Boolean(e.uri)
  );
  return videoEntry?.uri ?? null;
}

export class ComposioGoogleCalendarProvider implements GoogleCalendarProvider {
  private readonly apiKey: string | undefined;

  constructor(apiKey = process.env.COMPOSIO_API_KEY?.trim()) {
    this.apiKey = apiKey || undefined;
  }

  isConfigured(): boolean {
    return process.env.CALENDAR_SYNC_ENABLED !== "false" && Boolean(this.apiKey);
  }

  private async callMcpTool(
    toolName: string,
    argumentsPayload: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    if (!this.apiKey) {
      throw new GoogleCalendarUnavailableError("COMPOSIO_API_KEY não configurada.");
    }

    const res = await fetch(COMPOSIO_MCP_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "x-consumer-api-key": this.apiKey,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: Date.now(),
        method: "tools/call",
        params: { name: toolName, arguments: argumentsPayload },
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (res.status === 401 || res.status === 403) {
      throw new GoogleCalendarUnavailableError(
        `Chave Composio rejeitada (${res.status}). Verifica COMPOSIO_API_KEY.`
      );
    }

    if (!res.ok) {
      throw new GoogleCalendarUnavailableError(
        `Falha HTTP ${res.status} ao contactar Composio.`
      );
    }

    return parseMcpSsePayload(await res.text());
  }

  private async executeTool(
    toolSlug: string,
    accountId: string,
    argumentsPayload: Record<string, unknown>
  ): Promise<{ successful: boolean; data: Record<string, unknown>; error?: string }> {
    const payload = await this.callMcpTool("COMPOSIO_MULTI_EXECUTE_TOOL", {
      sync_response_to_workbench: false,
      tools: [
        {
          tool_slug: toolSlug,
          account: accountId,
          arguments: argumentsPayload,
        },
      ],
    });
    return unwrapToolResult(payload);
  }

  async discoverActiveAccount(): Promise<DiscoveredGoogleCalendarAccount | null> {
    const envOverride = process.env.COMPOSIO_GCAL_ACCOUNT_ID?.trim();
    const payload = await this.callMcpTool("COMPOSIO_MANAGE_CONNECTIONS", {
      toolkits: [{ name: "googlecalendar", action: "list" }],
    });

    const results = ((payload.data ?? {}) as Record<string, unknown>).results as
      | Record<string, { accounts?: Array<Record<string, unknown>> }>
      | undefined;
    const accounts = results?.googlecalendar?.accounts ?? [];
    const activeAccounts = accounts.filter(
      (acc) => String(acc.status ?? "").toLowerCase() === "active"
    );

    if (activeAccounts.length === 0) return null;

    const chosen =
      (envOverride
        ? activeAccounts.find((acc) => String(acc.id ?? "") === envOverride)
        : undefined) ??
      activeAccounts.find((acc) => acc.is_default === true) ??
      activeAccounts[0];

    const userInfo = (chosen.user_info ?? {}) as Record<string, unknown>;
    const displayHandle = String(
      userInfo.summary ?? userInfo.email ?? chosen.id ?? "Google Calendar"
    );

    return {
      externalAccountId: String(chosen.id),
      displayHandle,
    };
  }

  async listCalendars(accountId: string): Promise<GoogleCalendarOption[]> {
    const res = await this.executeTool("GOOGLECALENDAR_LIST_CALENDARS", accountId, {
      max_results: 100,
    });
    if (!res.successful) {
      throw new GoogleCalendarUnavailableError(
        res.error ?? "Erro ao listar calendários Google."
      );
    }

    const rawList = Array.isArray(res.data.calendars)
      ? (res.data.calendars as Array<Record<string, unknown>>)
      : Array.isArray(res.data.items)
        ? (res.data.items as Array<Record<string, unknown>>)
        : [];

    return rawList.map((cal) => {
      const accessRole = String(cal.accessRole ?? "reader");
      return {
        id: String(cal.id ?? "primary"),
        summary: String(cal.summary ?? cal.id ?? "Calendário"),
        primary: Boolean(cal.primary),
        accessRole,
        writable: isWritableCalendarRole(accessRole),
        timeZone: cal.timeZone ? String(cal.timeZone) : undefined,
      };
    });
  }

  async listEvents(params: {
    accountId: string;
    calendarId: string;
    timeMin?: string;
    timeMax?: string;
    pageToken?: string | null;
    syncToken?: string | null;
  }): Promise<GoogleCalendarEventsListResult> {
    const args: Record<string, unknown> = {
      calendarId: params.calendarId || "primary",
      maxResults: 250,
      showDeleted: true,
    };

    if (params.syncToken) {
      args.syncToken = params.syncToken;
    } else {
      args.singleEvents = true;
      if (params.timeMin) args.timeMin = params.timeMin;
      if (params.timeMax) args.timeMax = params.timeMax;
    }
    if (params.pageToken) args.pageToken = params.pageToken;

    const res = await this.executeTool("GOOGLECALENDAR_EVENTS_LIST", params.accountId, args);
    if (!res.successful) {
      if (params.syncToken && isSyncTokenExpiredError(res.error)) {
        return {
          events: [],
          nextPageToken: null,
          nextSyncToken: null,
          syncTokenExpired: true,
        };
      }
      throw new GoogleCalendarUnavailableError(
        res.error ?? "Erro ao ler eventos do Google Calendar."
      );
    }

    const items = Array.isArray(res.data.items)
      ? (res.data.items as GoogleCalendarRawEvent[])
      : [];

    return {
      events: items,
      nextPageToken:
        typeof res.data.nextPageToken === "string" && res.data.nextPageToken.length > 0
          ? res.data.nextPageToken
          : null,
      nextSyncToken:
        typeof res.data.nextSyncToken === "string" && res.data.nextSyncToken.length > 0
          ? res.data.nextSyncToken
          : null,
      syncTokenExpired: false,
    };
  }

  async createEvent(params: {
    accountId: string;
    calendarId: string;
    summary: string;
    description?: string;
    location?: string;
    startDatetime: string;
    endDatetime: string;
    timezone: string;
    allDayDate?: { startDate: string; endDate: string };
    colorId?: string;
    recurrence?: string[];
    attendees?: string[];
    reminders?: CalendarRemindersConfig;
    transparency?: CalendarTransparency;
    visibility?: CalendarVisibility;
    createMeetingRoom?: boolean;
    sendUpdates?: "all" | "none";
    extendedPrivateProperties?: Record<string, string>;
  }): Promise<GoogleCalendarRawEvent> {
    const args: Record<string, unknown> = {
      calendar_id: params.calendarId || "primary",
      summary: params.summary,
      create_meeting_room: Boolean(params.createMeetingRoom),
      send_updates: params.sendUpdates ?? (params.attendees?.length ? "all" : "none"),
    };
    if (params.description) args.description = params.description;
    if (params.location) args.location = params.location;
    if (params.allDayDate) {
      args.start_date = params.allDayDate.startDate;
      args.end_date = params.allDayDate.endDate;
    } else {
      args.start_datetime = params.startDatetime;
      args.end_datetime = params.endDatetime;
      args.timezone = params.timezone;
    }
    if (params.recurrence && params.recurrence.length > 0) {
      args.recurrence = params.recurrence;
    }
    if (params.attendees && params.attendees.length > 0) {
      args.attendees = params.attendees;
    }
    if (params.transparency) args.transparency = params.transparency;
    if (params.visibility) args.visibility = params.visibility;
    if (params.extendedPrivateProperties) {
      args.extended_properties = { private: params.extendedPrivateProperties };
    }

    const res = await this.executeTool("GOOGLECALENDAR_CREATE_EVENT", params.accountId, args);
    if (!res.successful) {
      throw new GoogleCalendarUnavailableError(
        res.error ?? "Não foi possível criar o evento no Google Calendar."
      );
    }

    const created = unwrapEventPayload(res.data);
    if (created.id && (params.colorId || params.reminders)) {
      return this.patchEvent({
        accountId: params.accountId,
        calendarId: params.calendarId,
        eventId: created.id,
        colorId: params.colorId,
        reminders: params.reminders,
        sendUpdates: "none",
      }).catch(() => created);
    }
    return created;
  }

  async patchEvent(params: {
    accountId: string;
    calendarId: string;
    eventId: string;
    summary?: string;
    description?: string;
    location?: string;
    startTime?: string;
    endTime?: string;
    timezone?: string;
    status?: "confirmed" | "tentative" | "cancelled";
    colorId?: string;
    recurrence?: string[];
    attendees?: string[];
    reminders?: CalendarRemindersConfig;
    transparency?: CalendarTransparency;
    visibility?: CalendarVisibility;
    sendUpdates?: "all" | "none";
    extendedPrivateProperties?: Record<string, string>;
  }): Promise<GoogleCalendarRawEvent> {
    const args: Record<string, unknown> = {
      calendar_id: params.calendarId || "primary",
      event_id: params.eventId,
      send_updates: params.sendUpdates ?? "none",
    };
    if (params.summary !== undefined) args.summary = params.summary;
    if (params.description !== undefined) args.description = params.description;
    if (params.location !== undefined) args.location = params.location;
    if (params.startTime !== undefined) args.start_time = params.startTime;
    if (params.endTime !== undefined) args.end_time = params.endTime;
    if (params.timezone !== undefined) args.timezone = params.timezone;
    if (params.status !== undefined) args.status = params.status;
    if (params.colorId !== undefined) args.color_id = params.colorId;
    if (params.recurrence !== undefined) args.recurrence = params.recurrence;
    if (params.attendees !== undefined) args.attendees = params.attendees;
    if (params.reminders !== undefined) args.reminders = params.reminders;
    if (params.transparency !== undefined) args.transparency = params.transparency;
    if (params.visibility !== undefined) args.visibility = params.visibility;
    if (params.extendedPrivateProperties) {
      args.extended_properties = { private: params.extendedPrivateProperties };
    }

    const res = await this.executeTool("GOOGLECALENDAR_PATCH_EVENT", params.accountId, args);
    if (!res.successful) {
      throw new GoogleCalendarUnavailableError(
        res.error ?? "Não foi possível atualizar o evento no Google Calendar."
      );
    }

    return unwrapEventPayload(res.data);
  }

  async deleteEvent(params: {
    accountId: string;
    calendarId: string;
    eventId: string;
  }): Promise<void> {
    const res = await this.executeTool("GOOGLECALENDAR_DELETE_EVENT", params.accountId, {
      calendar_id: params.calendarId || "primary",
      event_id: params.eventId,
      send_updates: "none",
    });

    if (!res.successful) {
      const lower = (res.error ?? "").toLowerCase();
      if (lower.includes("404") || lower.includes("410")) return;
      throw new GoogleCalendarUnavailableError(
        res.error ?? "Não foi possível remover o evento no Google Calendar."
      );
    }
  }

  async watchEvents(params: {
    accountId: string;
    calendarId: string;
    channelId: string;
    token: string;
    address: string;
  }): Promise<WatchChannelResult> {
    const res = await this.executeTool("GOOGLECALENDAR_EVENTS_WATCH", params.accountId, {
      calendarId: params.calendarId || "primary",
      id: params.channelId,
      type: "web_hook",
      address: params.address,
      token: params.token,
    });

    if (!res.successful) {
      throw new GoogleCalendarUnavailableError(
        res.error ?? "Não foi possível registar o canal de notificações Google."
      );
    }

    const expirationRaw = res.data.expiration;
    const expMs =
      typeof expirationRaw === "number" || typeof expirationRaw === "string"
        ? Number(expirationRaw)
        : Date.now() + 6 * 86400_000;
    const expirationIso = Number.isFinite(expMs)
      ? new Date(expMs).toISOString()
      : new Date(Date.now() + 6 * 86400_000).toISOString();

    return {
      channelId: String(res.data.id ?? params.channelId),
      resourceId: String(res.data.resourceId ?? ""),
      expirationIso,
    };
  }

  async stopWatchChannel(params: {
    accountId: string;
    channelId: string;
    resourceId: string;
  }): Promise<void> {
    const res = await this.executeTool("GOOGLECALENDAR_CHANNELS_STOP", params.accountId, {
      id: params.channelId,
      resourceId: params.resourceId,
    });
    if (!res.successful) {
      const lower = (res.error ?? "").toLowerCase();
      if (lower.includes("404") || lower.includes("410")) return;
      throw new GoogleCalendarUnavailableError(
        res.error ?? "Erro ao encerrar canal watch Google."
      );
    }
  }
}
