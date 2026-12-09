import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CalendarEngine } from "@/components/xflow/calendar/CalendarEngine";
import type {
  Appointment,
  CalendarSyncStatusSummary,
  ExternalCalendarEvent,
  WorkshopBay,
} from "@/domains/calendar/types";
import {
  addCivilDays,
  civilDateFromKey,
  civilDateKey,
  startOfCivilWeek,
  todayWorkshopDateKey,
  workshopIsoFromWallTime,
} from "@/domains/calendar/datetime";
import { countPortugalWorkingDaysBetween } from "@/domains/calendar/holidays-pt";

const mockRefresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}));

const mockSyncAction = vi.fn();
const mockListCalendarsAction = vi.fn();
const mockSaveExternalEventAction = vi.fn();
const mockDuplicateAppointmentAction = vi.fn();

vi.mock("@/app/actions/calendar", () => ({
  syncGoogleCalendarAction: (...args: unknown[]) => mockSyncAction(...args),
  listSelectableGoogleCalendarsAction: (...args: unknown[]) =>
    mockListCalendarsAction(...args),
  selectTargetGoogleCalendarAction: vi.fn().mockResolvedValue({ ok: true }),
  saveExternalCalendarEventAction: (...args: unknown[]) =>
    mockSaveExternalEventAction(...args),
  deleteExternalCalendarEventAction: vi.fn().mockResolvedValue({ ok: true, synced: true }),
  convertExternalEventToAppointmentAction: vi.fn().mockResolvedValue({ ok: true }),
  saveAppointmentAction: vi.fn().mockResolvedValue({ ok: true }),
  forceSaveAppointmentAction: vi.fn().mockResolvedValue({ ok: true }),
  moveAppointmentAction: vi.fn().mockResolvedValue({ ok: true }),
  moveExternalCalendarEventAction: vi.fn().mockResolvedValue({ ok: true, synced: true }),
  duplicateAppointmentAction: (...args: unknown[]) =>
    mockDuplicateAppointmentAction(...args),
  registerCalendarWatchAction: vi.fn().mockResolvedValue({ ok: true, active: true }),
  cancelAppointmentAction: vi.fn().mockResolvedValue({ ok: true }),
  retryAppointmentGoogleSyncAction: vi.fn().mockResolvedValue({ ok: true }),
  createBayAction: vi.fn().mockResolvedValue({ ok: true }),
  updateBayAction: vi.fn().mockResolvedValue({ ok: true }),
  deleteBayAction: vi.fn().mockResolvedValue({ ok: true }),
  assignVehicleToBayAction: vi.fn().mockResolvedValue({ ok: true }),
}));

const TODAY = todayWorkshopDateKey();
const START_ISO = workshopIsoFromWallTime(TODAY, "10:00") ?? "2026-12-01T10:00:00.000Z";
const END_ISO = workshopIsoFromWallTime(TODAY, "12:00") ?? "2026-12-01T12:00:00.000Z";
const EXT_START_ISO = workshopIsoFromWallTime(TODAY, "14:00") ?? "2026-12-01T14:00:00.000Z";
const EXT_END_ISO = workshopIsoFromWallTime(TODAY, "15:00") ?? "2026-12-01T15:00:00.000Z";

const BAYS: WorkshopBay[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    organizationId: "9f0ee81e-33c1-47a6-ac6c-670b64c41fc2",
    name: "Sala Limpa PPF",
    code: "PPF-1",
    serviceType: "ppf",
    defaultTechnicianName: "João",
    status: "available",
  },
];

const APPOINTMENTS: Appointment[] = [
  {
    id: "22222222-2222-4222-8222-222222222222",
    organizationId: "9f0ee81e-33c1-47a6-ac6c-670b64c41fc2",
    vehicleId: "33333333-3333-4333-8333-333333333333",
    vehiclePlate: "AA-11-BB",
    vehicleModel: "Porsche 911 GT3",
    customerId: "44444444-4444-4444-8444-444444444444",
    customerName: "Tiago Silva",
    bayId: BAYS[0].id,
    bayName: BAYS[0].name,
    technicianName: "João",
    serviceTitle: "Full PPF",
    startTime: "10:00",
    endTime: "12:00",
    date: TODAY,
    startIso: START_ISO,
    endIso: END_ISO,
    estimatedHours: 2,
    status: "confirmed",
    googleSync: {
      calendarId: "xmotionwrap@gmail.com",
      externalEventId: "evt_1",
      syncStatus: "synced",
    },
  },
];

const EXTERNAL_EVENTS: ExternalCalendarEvent[] = [
  {
    id: "55555555-5555-4555-8555-555555555555",
    organizationId: "9f0ee81e-33c1-47a6-ac6c-670b64c41fc2",
    calendarId: "xmotionwrap@gmail.com",
    externalEventId: "evt_google_only",
    title: "Reunião cliente BMW M3",
    location: "X-Motion",
    startTime: "14:00",
    endTime: "15:00",
    date: TODAY,
    startIso: EXT_START_ISO,
    endIso: EXT_END_ISO,
    allDay: false,
    status: "confirmed",
    syncStatus: "synced",
  },
];

const SYNC_STATUS: CalendarSyncStatusSummary = {
  configured: true,
  connected: true,
  status: "active",
  accountEmail: "xmotionwrap@gmail.com",
  selectedCalendarId: "xmotionwrap@gmail.com",
  selectedCalendarName: "xmotionwrap@gmail.com",
  lastSyncedAt: new Date().toISOString(),
  pendingCount: 0,
  errorCount: 0,
  conflictCount: 0,
  watchActive: true,
  watchExpiration: "2026-12-08T10:00:00.000Z",
};

describe("CalendarEngine Google Calendar UI integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSyncAction.mockResolvedValue({
      ok: true,
      report: {
        ok: true,
        pulled: 1,
        updatedAppointments: 0,
        cancelledAppointments: 0,
        conflicts: 0,
        pushedAppointments: 0,
        pushedExternalEvents: 0,
        errors: [],
      },
    });
    mockDuplicateAppointmentAction.mockResolvedValue({
      ok: true,
      appointmentId: "77777777-7777-4777-8777-777777777777",
      googleSynced: true,
    });
    mockListCalendarsAction.mockResolvedValue({
      ok: true,
      calendars: [
        {
          id: "xmotionwrap@gmail.com",
          summary: "xmotionwrap@gmail.com",
          primary: true,
          accessRole: "owner",
          writable: true,
        },
      ],
    });
    mockSaveExternalEventAction.mockResolvedValue({
      ok: true,
      synced: true,
      event: EXTERNAL_EVENTS[0],
    });
  });

  it("displays Google sync strip, external Google events, and triggers sync", async () => {
    render(
      <CalendarEngine
        initialAppointments={APPOINTMENTS}
        initialExternalEvents={EXTERNAL_EVENTS}
        initialSyncStatus={SYNC_STATUS}
        bays={BAYS}
        technicians={[{ id: "66666666-6666-4666-8666-666666666666", name: "João" }]}
        vehicles={[
          {
            id: APPOINTMENTS[0].vehicleId,
            label: "Porsche 911 GT3 (AA-11-BB)",
            customerId: APPOINTMENTS[0].customerId,
          },
        ]}
        canManageBays={true}
      />
    );

    expect(screen.getByText(/Google Calendar · xmotionwrap@gmail.com/i)).toBeInTheDocument();
    expect(screen.getByText("Reunião cliente BMW M3")).toBeInTheDocument();
    expect(screen.getByText("Porsche 911 GT3")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Sincronizar$/i }));
    await waitFor(() => {
      expect(mockSyncAction).toHaveBeenCalledWith(false);
    });
  });

  it("opens Google event modal and converts event to workshop appointment modal", async () => {
    render(
      <CalendarEngine
        initialAppointments={APPOINTMENTS}
        initialExternalEvents={EXTERNAL_EVENTS}
        initialSyncStatus={SYNC_STATUS}
        bays={BAYS}
        technicians={[{ id: "66666666-6666-4666-8666-666666666666", name: "João" }]}
        vehicles={[
          {
            id: APPOINTMENTS[0].vehicleId,
            label: "Porsche 911 GT3 (AA-11-BB)",
            customerId: APPOINTMENTS[0].customerId,
          },
        ]}
        canManageBays={true}
      />
    );

    fireEvent.click(screen.getByText("Reunião cliente BMW M3"));
    expect(screen.getByRole("heading", { name: "Evento Google Calendar" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Converter em marcação/i }));
    expect(
      screen.getByRole("heading", { name: /Converter evento Google em marcação/i })
    ).toBeInTheDocument();
  });

  it("shows real-time badge, filters by search, expands Google options, and duplicates appointment", async () => {
    render(
      <CalendarEngine
        initialAppointments={APPOINTMENTS}
        initialExternalEvents={EXTERNAL_EVENTS}
        initialSyncStatus={SYNC_STATUS}
        bays={BAYS}
        technicians={[{ id: "66666666-6666-4666-8666-666666666666", name: "João" }]}
        vehicles={[
          {
            id: APPOINTMENTS[0].vehicleId,
            label: "Porsche 911 GT3 (AA-11-BB)",
            customerId: APPOINTMENTS[0].customerId,
          },
        ]}
        canManageBays={true}
      />
    );

    expect(screen.getByText(/Tempo real/i)).toBeInTheDocument();

    // Pesquisa filtra marcação / evento Google
    const searchInput = screen.getByLabelText("Pesquisar na agenda");
    fireEvent.change(searchInput, { target: { value: "BMW M3" } });
    expect(screen.getByText("Reunião cliente BMW M3")).toBeInTheDocument();
    expect(screen.queryByText("Porsche 911 GT3")).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "" } });
    expect(screen.getByText("Porsche 911 GT3")).toBeInTheDocument();

    // Abrir modal da marcação: opções Google Calendar visíveis diretamente + duplicar (+1 dia)
    fireEvent.click(screen.getByText("Porsche 911 GT3"));
    expect(screen.getByRole("heading", { name: /Editar marcação/i })).toBeInTheDocument();

    expect(screen.getByLabelText(/Data de início/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Hora de início/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Hora de fim/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Data de fim/i)).toBeInTheDocument();
    expect(screen.getByText(/Todo o dia/i)).toBeInTheDocument();
    expect(screen.getByText(/Cor no Google Calendar/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Repetição/i)).toBeInTheDocument();
    expect(screen.getByText(/Adicionar videoconferência do Google Meet/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Adicionar notificação/i })).toBeInTheDocument();

    // Testar personalização de repetição
    fireEvent.change(screen.getByLabelText(/Repetição/i), { target: { value: "custom" } });
    expect(screen.getByLabelText(/Intervalo de repetição/i)).toBeInTheDocument();

    // Testar adicionar notificação múltipla
    fireEvent.click(screen.getByRole("button", { name: /Adicionar notificação/i }));
    expect(screen.getByLabelText(/Método da notificação 2/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Duplicar \(\+1 dia\)/i }));
    await waitFor(() => {
      expect(mockDuplicateAppointmentAction).toHaveBeenCalledTimes(1);
    });
  }, 15000);

  it("allows switching between Workshop Appointment and Google Event when creating", async () => {
    render(
      <CalendarEngine
        initialAppointments={APPOINTMENTS}
        initialExternalEvents={EXTERNAL_EVENTS}
        initialSyncStatus={SYNC_STATUS}
        bays={BAYS}
        technicians={[{ id: "66666666-6666-4666-8666-666666666666", name: "João" }]}
        vehicles={[
          {
            id: APPOINTMENTS[0].vehicleId,
            label: "Porsche 911 GT3 (AA-11-BB)",
            customerId: APPOINTMENTS[0].customerId,
          },
        ]}
        canManageBays={true}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Nova marcação/i }));
    expect(screen.getByRole("heading", { name: /Nova marcação/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Trabalho$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Cliente$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Viatura$/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Evento Google \/ Bloqueio/i }));
    expect(screen.getByRole("heading", { name: /Novo evento \/ bloqueio/i })).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Adicionar título/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Trabalho \(opc\.\)/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Cliente \(opc\.\)/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Viatura \(opc\.\)/i)).toBeInTheDocument();
  });

  it("fills all days between start date and end date in week and month views", () => {
    const weekStart = civilDateKey(startOfCivilWeek(civilDateFromKey(TODAY)));
    const day1 = weekStart;
    const day3 = civilDateKey(addCivilDays(civilDateFromKey(weekStart), 2));
    const spanStartIso = workshopIsoFromWallTime(day1, "09:00")!;
    const spanEndIso = workshopIsoFromWallTime(day3, "18:00")!;

    render(
      <CalendarEngine
        initialAppointments={[
          {
            ...APPOINTMENTS[0],
            id: "88888888-8888-4888-8888-888888888888",
            date: day1,
            startIso: spanStartIso,
            endIso: spanEndIso,
            estimatedHours: 57,
          },
        ]}
        initialExternalEvents={[]}
        initialSyncStatus={SYNC_STATUS}
        bays={BAYS}
        technicians={[{ id: "66666666-6666-4666-8666-666666666666", name: "João" }]}
        customers={[{ id: APPOINTMENTS[0].customerId, name: "Tiago Silva" }]}
        vehicles={[
          {
            id: APPOINTMENTS[0].vehicleId,
            label: "Porsche 911 GT3 (AA-11-BB)",
            customerId: APPOINTMENTS[0].customerId,
            customerName: "Tiago Silva",
          },
        ]}
        canManageBays={true}
      />
    );

    // Na vista Semana, aparece apenas nos dias úteis (excluindo feriados em Portugal / domingos)
    const expectedVisibleDays = countPortugalWorkingDaysBetween(day1, day3);
    expect(screen.getAllByText("Porsche 911 GT3")).toHaveLength(expectedVisibleDays);
  });
});
