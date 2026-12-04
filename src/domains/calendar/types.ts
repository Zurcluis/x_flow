export interface WorkshopBay {
  id: string;
  organizationId: string;
  name: string;
  code: string;
  serviceType: "ppf" | "wrap" | "detailing" | "tint" | "general";
  defaultTechnicianId?: string;
  defaultTechnicianName: string;
  status: "available" | "occupied" | "maintenance";
}

export type AppointmentStatus =
  | "scheduled"
  | "confirmed"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "no_show";

export const WORKSHOP_JOB_OPTIONS: readonly string[] = [
  "Full PPF",
  "PPF Frente (Full Front)",
  "PPF Parcial / Zonas de Risco",
  "Car Wrap (Mudança de Cor)",
  "Wrap Parcial / Chrome Delete",
  "Detailing & Polimento",
  "Proteção Cerâmica",
  "Película Solar / Vidros",
  "Higienização Interior",
  "Comunicação Visual",
  "Decoração de Interiores",
  "Inspeção / Orçamento",
  "Entrega de Viatura",
] as const;

export const VEHICLE_OPTIONAL_JOBS: readonly string[] = [
  "Comunicação Visual",
  "Decoração de Interiores",
] as const;

export function isVehicleOptionalJob(jobOrNotes?: string | null): boolean {
  const normalized = (jobOrNotes ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
  if (!normalized) return false;
  return (
    normalized.includes("comunicacao visual") ||
    normalized.includes("decoracao de interiores")
  );
}

export type ExternalCalendarSyncStatus = "synced" | "pending" | "error" | "conflict";

export type GoogleCalendarAccountStatus = "active" | "needs_reauth" | "paused";

export type CalendarTransparency = "opaque" | "transparent";
export type CalendarVisibility = "default" | "public" | "private";

export interface CalendarReminder {
  method: "popup" | "email";
  minutes: number;
}

export interface CalendarRemindersConfig {
  useDefault: boolean;
  overrides?: CalendarReminder[];
}

export interface AppointmentSyncMeta {
  calendarId: string;
  externalEventId: string;
  htmlLink?: string;
  syncStatus: ExternalCalendarSyncStatus;
  lastError?: string;
  lastSyncedAt?: string;
}

export interface Appointment {
  id: string;
  organizationId: string;
  quoteId?: string;
  quoteNumber?: string;
  vehicleId: string;
  vehiclePlate: string;
  vehicleModel: string;
  customerId: string;
  customerName: string;
  bayId: string;
  bayName: string;
  technicianId?: string;
  technicianName: string;
  serviceTitle: string;
  startTime: string; // ISO or '09:00'
  endTime: string; // ISO or '17:30'
  date: string; // '2026-08-28'
  startIso?: string; // ISO completo (calendário)
  endIso?: string; // ISO completo (calendário)
  estimatedHours: number;
  status: AppointmentStatus;
  notes?: string;
  location?: string;
  colorId?: string;
  recurrenceRule?: string;
  attendees?: string[];
  reminders?: CalendarRemindersConfig;
  transparency?: CalendarTransparency;
  visibility?: CalendarVisibility;
  meetLink?: string;
  createMeetRoom?: boolean;
  googleSync?: AppointmentSyncMeta;
}

export interface ExternalCalendarEvent {
  id: string;
  organizationId: string;
  calendarId: string;
  externalEventId: string;
  title: string;
  description?: string;
  location?: string;
  startTime: string; // 'HH:MM' no fuso da oficina
  endTime: string; // 'HH:MM' no fuso da oficina
  date: string; // 'YYYY-MM-DD' no fuso da oficina
  startIso: string;
  endIso: string;
  allDay: boolean;
  status: "confirmed" | "tentative" | "cancelled";
  htmlLink?: string;
  linkedAppointmentId?: string;
  syncStatus: "synced" | "pending" | "error";
  lastError?: string;
  colorId?: string;
  recurrenceRule?: string;
  attendees?: string[];
  reminders?: CalendarRemindersConfig;
  transparency?: CalendarTransparency;
  visibility?: CalendarVisibility;
  meetLink?: string;
  createMeetRoom?: boolean;
}

export interface GoogleCalendarOption {
  id: string;
  summary: string;
  primary: boolean;
  accessRole: string;
  writable: boolean;
  timeZone?: string;
}

export interface CalendarSyncAccountRecord {
  id: string;
  organizationId: string;
  provider: "composio";
  externalAccountId: string;
  displayHandle: string;
  selectedCalendarId: string;
  selectedCalendarName: string | null;
  syncToken: string | null;
  status: GoogleCalendarAccountStatus;
  lastSyncedAt: string | null;
  lastError: string | null;
  watchChannelId: string | null;
  watchResourceId: string | null;
  watchTokenHash: string | null;
  watchExpiration: string | null;
  watchAddress: string | null;
}

export interface CalendarSyncStatusSummary {
  configured: boolean;
  connected: boolean;
  status: GoogleCalendarAccountStatus | "disconnected";
  accountEmail?: string;
  externalAccountId?: string;
  selectedCalendarId: string;
  selectedCalendarName?: string;
  lastSyncedAt?: string;
  lastError?: string;
  watchActive: boolean;
  watchExpiration?: string;
  pendingCount: number;
  errorCount: number;
  conflictCount: number;
}
