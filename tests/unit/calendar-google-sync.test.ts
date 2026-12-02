import { describe, expect, it, vi } from "vitest";
import {
  GOOGLE_EVENT_COLORS,
  buildCustomRrule,
  buildGoogleEventPayloadFromAppointment,
  buildRruleFromPreset,
  computeAppointmentSyncHash,
  describeRrulePt,
  extractGoogleServiceNotesFromDescription,
  extractXflowAppointmentIdFromGoogleEvent,
  getGoogleColorHex,
  isSyncTokenExpiredError,
  isWritableCalendarRole,
  needsWatchRenewal,
  normalizeAttendeeEmails,
  parseCustomRrule,
  parseGoogleEventDateBounds,
  parseRruleToPreset,
  shouldAutoSyncCalendar,
} from "@/domains/calendar/google-sync";
import type { Appointment } from "@/domains/calendar/types";
import {
  ComposioGoogleCalendarProvider,
  GoogleCalendarAuthError,
} from "@/server/calendar/composio-google";

const SAMPLE_APPOINTMENT: Appointment = {
  id: "11111111-1111-4111-8111-111111111111",
  organizationId: "9f0ee81e-33c1-47a6-ac6c-670b64c41fc2",
  quoteNumber: "ORC-2026-014",
  vehicleId: "22222222-2222-4222-8222-222222222222",
  vehiclePlate: "AA-00-BB",
  vehicleModel: "Porsche 911 GT3",
  customerId: "33333333-3333-4333-8333-333333333333",
  customerName: "Tiago Silva",
  bayId: "44444444-4444-4444-8444-444444444444",
  bayName: "Sala Limpa PPF",
  technicianId: "55555555-5555-4555-8555-555555555555",
  technicianName: "João",
  serviceTitle: "Full PPF",
  startTime: "09:00",
  endTime: "13:00",
  date: "2026-12-02",
  startIso: "2026-12-02T09:00:00.000Z",
  endIso: "2026-12-02T13:00:00.000Z",
  estimatedHours: 4,
  status: "confirmed",
  notes: "Full PPF",
};

function sseJson(payload: unknown): string {
  return `event: message\ndata: ${JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    result: { content: [{ type: "text", text: JSON.stringify(payload) }] },
  })}\n`;
}

describe("calendar google-sync domain rules", () => {
  it("builds Google Calendar payload with Lisbon timezone and no Meet link", () => {
    const payload = buildGoogleEventPayloadFromAppointment(SAMPLE_APPOINTMENT, "primary");
    expect(payload.summary).toBe("[X-Flow] Porsche 911 GT3 (AA-00-BB) — Tiago Silva");
    expect(payload.location).toBe("X-Motion — Sala Limpa PPF");
    expect(payload.timezone).toBe("Europe/Lisbon");
    expect(payload.create_meeting_room).toBe(false);
    expect(payload.send_updates).toBe("none");
    expect(payload.extended_properties.private.xflow_appointment_id).toBe(
      SAMPLE_APPOINTMENT.id
    );
    expect(payload.description).toContain(`[xflow_appointment_id:${SAMPLE_APPOINTMENT.id}]`);
    expect(extractGoogleServiceNotesFromDescription(payload.description)).toBe("Full PPF");
  });

  it("computes deterministic sync hash sensitive to schedule/status changes", () => {
    const h1 = computeAppointmentSyncHash(SAMPLE_APPOINTMENT);
    const h2 = computeAppointmentSyncHash({ ...SAMPLE_APPOINTMENT });
    const h3 = computeAppointmentSyncHash({
      ...SAMPLE_APPOINTMENT,
      endIso: "2026-12-02T14:00:00.000Z",
    });
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });

  it("parses timed and all-day Google Calendar events in workshop timezone", () => {
    const timed = parseGoogleEventDateBounds(
      { dateTime: "2026-07-15T10:30:00Z" },
      { dateTime: "2026-07-15T12:00:00Z" }
    );
    expect(timed).not.toBeNull();
    // Em julho Lisboa está em WEST (UTC+1)
    expect(timed?.allDay).toBe(false);
    expect(timed?.date).toBe("2026-07-15");
    expect(timed?.startTime).toBe("11:30");
    expect(timed?.endTime).toBe("13:00");

    const allDay = parseGoogleEventDateBounds(
      { date: "2026-12-05" },
      { date: "2026-12-06" }
    );
    expect(allDay).not.toBeNull();
    expect(allDay?.allDay).toBe(true);
    expect(allDay?.date).toBe("2026-12-05");
    expect(allDay?.startTime).toBe("00:00");
    expect(allDay?.endTime).toBe("23:59");
  });

  it("extracts xflow_appointment_id from extendedProperties or description marker", () => {
    expect(
      extractXflowAppointmentIdFromGoogleEvent({
        extendedProperties: { private: { xflow_appointment_id: SAMPLE_APPOINTMENT.id } },
      })
    ).toBe(SAMPLE_APPOINTMENT.id);

    expect(
      extractXflowAppointmentIdFromGoogleEvent({
        description: `Notas\n[xflow_appointment_id:${SAMPLE_APPOINTMENT.id}]`,
      })
    ).toBe(SAMPLE_APPOINTMENT.id);

    expect(extractXflowAppointmentIdFromGoogleEvent({ description: "Evento normal" })).toBeNull();
  });

  it("validates writable calendar roles, sync token expiry and auto-sync staleness", () => {
    expect(isWritableCalendarRole("owner")).toBe(true);
    expect(isWritableCalendarRole("writer")).toBe(true);
    expect(isWritableCalendarRole("reader")).toBe(false);

    expect(isSyncTokenExpiredError("HTTP 410 Gone: Sync token is no longer valid")).toBe(true);
    expect(isSyncTokenExpiredError("Network timeout")).toBe(false);

    const now = Date.parse("2026-12-01T10:05:00Z");
    expect(shouldAutoSyncCalendar(null, now)).toBe(true);
    expect(shouldAutoSyncCalendar("2026-12-01T10:04:50Z", now)).toBe(false);
    expect(shouldAutoSyncCalendar("2026-12-01T10:02:00Z", now)).toBe(true);
  });

  it("handles Google event colors, RRULE presets, attendees, and watch renewal", () => {
    expect(GOOGLE_EVENT_COLORS).toHaveLength(11);
    expect(getGoogleColorHex("6")).toBe("#f4511e");
    expect(getGoogleColorHex("999")).toBeNull();

    const rrule = buildRruleFromPreset("biweekly", 6);
    expect(rrule).toBe("RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=6");
    expect(parseRruleToPreset(rrule)).toEqual({ preset: "biweekly", count: 6 });
    expect(describeRrulePt(rrule)).toContain("2 semanas");
    expect(buildRruleFromPreset("none")).toBeNull();

    const customRule = buildCustomRrule({
      freq: "WEEKLY",
      interval: 2,
      byDay: ["MO", "WE", "FR"],
      endType: "on",
      untilDate: "2026-12-31",
    });
    expect(customRule).toBe("RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE,FR;UNTIL=20261231T235959Z");
    expect(parseRruleToPreset(customRule).preset).toBe("custom");
    expect(parseCustomRrule(customRule)).toEqual({
      freq: "WEEKLY",
      interval: 2,
      byDay: ["MO", "WE", "FR"],
      endType: "on",
      untilDate: "2026-12-31",
      count: undefined,
    });
    expect(describeRrulePt(customRule)).toContain("2 semanas");

    expect(
      normalizeAttendeeEmails([" Cliente@XMotion.pt ", "invalid", "cliente@xmotion.pt", "equipa@xmotion.pt"])
    ).toEqual(["cliente@xmotion.pt", "equipa@xmotion.pt"]);

    const now = Date.parse("2026-12-01T10:00:00Z");
    expect(needsWatchRenewal(null, now)).toBe(true);
    expect(needsWatchRenewal("2026-12-02T10:00:00Z", now)).toBe(true); // 24h left < 36h threshold
    expect(needsWatchRenewal("2026-12-05T10:00:00Z", now)).toBe(false); // 96h left
  });
});

describe("ComposioGoogleCalendarProvider", () => {
  it("discovers active Google Calendar account and lists calendars", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          sseJson({
            successful: true,
            data: {
              results: {
                googlecalendar: {
                  accounts: [
                    {
                      id: "googlecalendar_aruke-wavy",
                      status: "ACTIVE",
                      is_default: true,
                      user_info: { summary: "xmotionwrap@gmail.com" },
                    },
                  ],
                },
              },
            },
          })
        )
      )
      .mockResolvedValueOnce(
        new Response(
          sseJson({
            successful: true,
            data: {
              results: [
                {
                  response: {
                    successful: true,
                    data: {
                      calendars: [
                        {
                          id: "xmotionwrap@gmail.com",
                          summary: "xmotionwrap@gmail.com",
                          primary: true,
                          accessRole: "owner",
                        },
                        {
                          id: "pt.portuguese#holiday@group.v.calendar.google.com",
                          summary: "Feriados em Portugal",
                          primary: false,
                          accessRole: "reader",
                        },
                      ],
                    },
                  },
                },
              ],
            },
          })
        )
      );

    vi.stubGlobal("fetch", fetchMock);
    try {
      const provider = new ComposioGoogleCalendarProvider("test-key");
      const account = await provider.discoverActiveAccount();
      expect(account).toEqual({
        externalAccountId: "googlecalendar_aruke-wavy",
        displayHandle: "xmotionwrap@gmail.com",
      });

      const calendars = await provider.listCalendars("googlecalendar_aruke-wavy");
      expect(calendars).toHaveLength(2);
      expect(calendars[0].writable).toBe(true);
      expect(calendars[1].writable).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("handles HTTP 410 syncToken expiry and OAuth 403 errors safely", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          sseJson({
            successful: true,
            data: {
              results: [
                {
                  response: {
                    successful: false,
                    error: "HTTP 410: Sync token is no longer valid, a full sync is required.",
                  },
                },
              ],
            },
          })
        )
      )
      .mockResolvedValueOnce(
        new Response(
          sseJson({
            successful: true,
            data: {
              results: [
                {
                  response: {
                    successful: false,
                    error: "403 ACCESS_TOKEN_SCOPE_INSUFFICIENT",
                  },
                },
              ],
            },
          })
        )
      );

    vi.stubGlobal("fetch", fetchMock);
    try {
      const provider = new ComposioGoogleCalendarProvider("test-key");
      const res = await provider.listEvents({
        accountId: "googlecalendar_aruke-wavy",
        calendarId: "primary",
        syncToken: "expired-token",
      });
      expect(res.syncTokenExpired).toBe(true);
      expect(res.events).toEqual([]);

      await expect(
        provider.createEvent({
          accountId: "googlecalendar_aruke-wavy",
          calendarId: "primary",
          summary: "Teste",
          startDatetime: "2026-12-02T09:00:00Z",
          endDatetime: "2026-12-02T10:00:00Z",
          timezone: "Europe/Lisbon",
        })
      ).rejects.toThrow(GoogleCalendarAuthError);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("chains patchEvent on createEvent when colorId/reminders set, and registers watch channel", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          sseJson({
            successful: true,
            data: {
              results: [
                {
                  response: {
                    successful: true,
                    data: {
                      id: "evt_new_1",
                      summary: "Full PPF",
                    },
                  },
                },
              ],
            },
          })
        )
      )
      .mockResolvedValueOnce(
        new Response(
          sseJson({
            successful: true,
            data: {
              results: [
                {
                  response: {
                    successful: true,
                    data: {
                      id: "evt_new_1",
                      colorId: "6",
                      hangoutLink: "https://meet.google.com/abc-defg-hij",
                    },
                  },
                },
              ],
            },
          })
        )
      )
      .mockResolvedValueOnce(
        new Response(
          sseJson({
            successful: true,
            data: {
              results: [
                {
                  response: {
                    successful: true,
                    data: {
                      id: "chan-1",
                      resourceId: "res-1",
                      expiration: String(Date.parse("2026-12-10T10:00:00.000Z")),
                    },
                  },
                },
              ],
            },
          })
        )
      );

    vi.stubGlobal("fetch", fetchMock);
    try {
      const provider = new ComposioGoogleCalendarProvider("test-key");
      const created = await provider.createEvent({
        accountId: "googlecalendar_aruke-wavy",
        calendarId: "primary",
        summary: "Full PPF",
        startDatetime: "2026-12-02T09:00:00Z",
        endDatetime: "2026-12-02T10:00:00Z",
        timezone: "Europe/Lisbon",
        colorId: "6",
        createMeetingRoom: true,
        reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 30 }] },
      });
      expect(created.id).toBe("evt_new_1");
      expect(created.colorId).toBe("6");
      expect(created.hangoutLink).toBe("https://meet.google.com/abc-defg-hij");

      const watch = await provider.watchEvents({
        accountId: "googlecalendar_aruke-wavy",
        calendarId: "primary",
        channelId: "chan-1",
        token: "secret-tok",
        address: "https://x-flow-roan.vercel.app/api/webhooks/google-calendar",
      });
      expect(watch.channelId).toBe("chan-1");
      expect(watch.resourceId).toBe("res-1");
      expect(watch.expirationIso).toBe("2026-12-10T10:00:00.000Z");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
