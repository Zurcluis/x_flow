import { describe, expect, it } from "vitest";
import {
  formatMuseBriefingEmail,
  isBriefingDue,
  isMuseActionableEmail,
  isWithinWorkshopWindow,
} from "@/domains/muse/rules";
import type { AssistantBriefing } from "@/domains/assistant/types";

describe("Muse email bridge rules", () => {
  describe("isWithinWorkshopWindow", () => {
    it("accepts weekday inside 08:30-17:30 Lisbon time", () => {
      // Monday 2026-12-14 10:00 UTC == 10:00 Lisbon (WET)
      expect(isWithinWorkshopWindow(new Date("2026-12-14T10:00:00Z"))).toBe(true);
      expect(isWithinWorkshopWindow(new Date("2026-12-14T08:30:00Z"))).toBe(true);
      expect(isWithinWorkshopWindow(new Date("2026-12-14T17:30:00Z"))).toBe(true);
    });

    it("rejects weekday outside 08:30-17:30 Lisbon time", () => {
      expect(isWithinWorkshopWindow(new Date("2026-12-14T08:15:00Z"))).toBe(false);
      expect(isWithinWorkshopWindow(new Date("2026-12-14T18:00:00Z"))).toBe(false);
    });

    it("accepts Saturday 09:00-13:00 and rejects Saturday afternoon & Sunday", () => {
      // Saturday 2026-12-12
      expect(isWithinWorkshopWindow(new Date("2026-12-12T09:00:00Z"))).toBe(true);
      expect(isWithinWorkshopWindow(new Date("2026-12-12T13:00:00Z"))).toBe(true);
      expect(isWithinWorkshopWindow(new Date("2026-12-12T14:00:00Z"))).toBe(false);
      // Sunday 2026-12-13
      expect(isWithinWorkshopWindow(new Date("2026-12-13T11:00:00Z"))).toBe(false);
    });
  });

  describe("isBriefingDue", () => {
    const mondayMorning = new Date("2026-12-14T10:00:00Z");

    it("returns false when disabled or sendBriefing is false", () => {
      expect(
        isBriefingDue({
          enabled: false,
          sendBriefing: true,
          cadenceMinutes: 60,
          lastBriefingAt: null,
          now: mondayMorning,
          workshopHoursOnly: true,
        })
      ).toBe(false);

      expect(
        isBriefingDue({
          enabled: true,
          sendBriefing: false,
          cadenceMinutes: 60,
          lastBriefingAt: null,
          now: mondayMorning,
          workshopHoursOnly: true,
        })
      ).toBe(false);
    });

    it("respects workshopHoursOnly and cadenceMinutes", () => {
      // Sunday with workshopHoursOnly=true -> false
      expect(
        isBriefingDue({
          enabled: true,
          sendBriefing: true,
          cadenceMinutes: 60,
          lastBriefingAt: null,
          now: new Date("2026-12-13T11:00:00Z"),
          workshopHoursOnly: true,
        })
      ).toBe(false);

      // 30 mins elapsed with cadence 60 -> false
      expect(
        isBriefingDue({
          enabled: true,
          sendBriefing: true,
          cadenceMinutes: 60,
          lastBriefingAt: new Date("2026-12-14T09:30:00Z"),
          now: mondayMorning,
          workshopHoursOnly: true,
        })
      ).toBe(false);

      // 61 mins elapsed with cadence 60 -> true
      expect(
        isBriefingDue({
          enabled: true,
          sendBriefing: true,
          cadenceMinutes: 60,
          lastBriefingAt: new Date("2026-12-14T08:59:00Z"),
          now: mondayMorning,
          workshopHoursOnly: true,
        })
      ).toBe(true);
    });
  });

  describe("isMuseActionableEmail", () => {
    it("ignores bounces and X-Flow self-generated emails", () => {
      expect(
        isMuseActionableEmail({
          messageId: "m1",
          sender: "Mail Delivery Subsystem <mailer-daemon@googlemail.com>",
          subject: "Delivery Status Notification (Failure)",
          messageText: "DNS Error",
        })
      ).toBe(false);

      expect(
        isMuseActionableEmail({
          messageId: "m2",
          sender: "xmotionwrap@gmail.com",
          subject: "[X-Flow] Atualização da Oficina — 2026-12-14 10:00",
          messageText: "Resumo...\n[X-Flow Auto]",
        })
      ).toBe(false);

      expect(
        isMuseActionableEmail({
          messageId: "m3",
          sender: "xmotionwrap@gmail.com",
          subject: "Re: xflow — teste de ligação",
          messageText: "Resposta automática\n[X-Flow Auto]",
        })
      ).toBe(false);
    });

    it("accepts real Muse questions/requests", () => {
      expect(
        isMuseActionableEmail({
          messageId: "m4",
          sender: "xmotionwrap@gmail.com",
          subject: "xflow — quais os carros na oficina hoje?",
          messageText: "Olá X-Flow, diz-me o que está agendado para hoje.",
        })
      ).toBe(true);
    });
  });

  describe("formatMuseBriefingEmail", () => {
    it("formats a structured Portuguese briefing with [X-Flow] subject and marker", () => {
      const briefing: AssistantBriefing = {
        generatedAt: "2026-12-14T10:00:00Z",
        operationalDate: "2026-12-14",
        timezone: "Europe/Lisbon",
        greeting: "Bom dia",
        firstName: "Luís",
        sources: [],
        priorities: [
          {
            id: "p1",
            kind: "work_order",
            title: "BMW M3 · Full PPF",
            detail: "Em curso na Baia 1",
            time: "09:00",
            href: "/production",
            severity: "warning",
          },
        ],
        agenda: [
          {
            id: "a1",
            kind: "appointment",
            title: "Porsche 911 · Check-in",
            detail: "Confirmada",
            time: "14:00",
            href: "/calendar",
            severity: "info",
          },
        ],
        activeWorks: [],
        blocked: [],
        quality: [],
        deliveries: [],
        quotes: [],
        stock: [],
        narration: "Bom dia, Luís. Hoje tens 1 marcação e 1 trabalho em curso.",
        hasAnyData: true,
      };

      const formatted = formatMuseBriefingEmail(briefing);
      expect(formatted.subject).toContain("[X-Flow] Atualização da Oficina");
      expect(formatted.body).toContain("BMW M3 · Full PPF");
      expect(formatted.body).toContain("Porsche 911 · Check-in");
      expect(formatted.body).toContain("[X-Flow Auto]");
    });
  });
});
