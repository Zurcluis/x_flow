import { describe, expect, it } from "vitest";
import {
  buildWeeklyForecast,
  estimateRemainingHoursForVehicle,
  estimateVehicleCompletion,
  simulateUrgentJobFit,
  weekMondayKey,
} from "@/domains/timebook/forecast";

describe("timebook forecast & weekly capacity", () => {
  it("computes vehicle completion within workshop hours and across days", () => {
    // Segunda-feira 14 Dez 2026, 09:00 UTC (em Lisboa também é 09:00 em Dezembro)
    const mondayMorning = new Date("2026-12-14T09:00:00.000Z");
    const sameDay = estimateVehicleCompletion(2, mondayMorning);
    expect(sameDay.isToday).toBe(true);
    expect(sameDay.completionTime).toBe("11:00");
    expect(sameDay.workdaysNeeded).toBe(1);

    // 10 horas úteis a partir de segunda 09:00 -> 7.5h na segunda + 2.5h na terça (08:30 -> 11:00)
    const nextDay = estimateVehicleCompletion(10, mondayMorning);
    expect(nextDay.isTomorrow).toBe(true);
    expect(nextDay.completionDateKey).toBe("2026-12-15");
    expect(nextDay.completionTime).toBe("11:00");
    expect(nextDay.workdaysNeeded).toBe(2);
  });

  it("estimates remaining hours from Time Book panel medians when available", () => {
    const res = estimateRemainingHoursForVehicle({
      panelCodes: ["hood", "roof", "front_bumper"],
      progress: [
        {
          panelCode: "hood",
          status: "completed",
          totalMinutes: 90,
          runningEntryId: null,
          runningStartedAt: null,
          completedAt: "2026-12-14T10:00:00.000Z",
          entries: [],
        },
        {
          panelCode: "roof",
          status: "in_progress",
          totalMinutes: 30,
          runningEntryId: null,
          runningStartedAt: null,
          completedAt: null,
          entries: [],
        },
      ],
      benchmarkParts: [
        {
          panelCode: "roof",
          panelName: "Tejadilho",
          serviceType: "Wrap",
          medianMinutes: 90,
          minMinutes: 60,
          maxMinutes: 120,
          sampleCount: 4,
          confidence: "initial",
        },
        {
          panelCode: "front_bumper",
          panelName: "Para-choques dianteiro",
          serviceType: "Wrap",
          medianMinutes: 180,
          minMinutes: 150,
          maxMinutes: 210,
          sampleCount: 4,
          confidence: "initial",
        },
      ],
      estimatedHours: 20,
    });

    // Tejadilho: 90 - 30 = 60 min; Para-choques: 180 min -> 240 min = 4h
    expect(res.source).toBe("timebook_panels");
    expect(res.remainingHours).toBe(4);
  });

  it("falls back to work order estimate when panel benchmarks are missing", () => {
    const res = estimateRemainingHoursForVehicle({
      panelCodes: ["hood", "roof"],
      progress: [
        {
          panelCode: "hood",
          status: "completed",
          totalMinutes: 120,
          runningEntryId: null,
          runningStartedAt: null,
          completedAt: "2026-12-14T10:00:00.000Z",
          entries: [],
        },
      ],
      benchmarkParts: [],
      estimatedHours: 10,
    });
    expect(res.source).toBe("work_order_estimate");
    expect(res.remainingHours).toBe(8);
  });

  it("builds weekly capacity and evaluates urgent job fit (e.g. óticas / frisos)", () => {
    const monday = weekMondayKey("2026-12-16");
    expect(monday).toBe("2026-12-14");

    const now = new Date("2026-12-14T08:00:00.000Z"); // Segunda antes de abrir
    const summary = buildWeeklyForecast(
      monday,
      [
        {
          id: "a1",
          label: "BMW Z4 — Wrap",
          status: "confirmed",
          startTime: "2026-12-14T08:30:00.000Z",
          endTime: "2026-12-18T17:30:00.000Z",
          estimatedHours: 36,
        },
        {
          id: "a2",
          label: "Cancelado",
          status: "cancelled",
          startTime: "2026-12-15T08:30:00.000Z",
          endTime: "2026-12-15T12:30:00.000Z",
          estimatedHours: 4,
        },
      ],
      now
    );

    // Seg-Sex 40h + Sáb 4h = 44h úteis; 36h marcadas -> 8h livres
    expect(summary.totalCapacityHours).toBe(44);
    expect(summary.allocatedHours).toBe(36);
    expect(summary.remainingFreeFromNowHours).toBe(8);

    // Ótica (1.5h) ou Frisos (3h) cabem num único dia (ex.: Sábado tem 4h livres)
    const frisosFit = simulateUrgentJobFit(summary, 3);
    expect(frisosFit.fitsInWeek).toBe(true);
    expect(frisosFit.suggestedMode).toBe("single_day");
    expect(frisosFit.freeAfterFitHours).toBe(5);

    // Trabalho de 12h não cabe nos 8h livres
    const bigFit = simulateUrgentJobFit(summary, 12);
    expect(bigFit.fitsInWeek).toBe(false);
    expect(bigFit.suggestedMode).toBe("no_fit");
    expect(bigFit.deficitHours).toBe(4);
  });
});
