import { describe, expect, it } from "vitest";
import {
  SATURDAY_HOURS,
  WORKDAY_HOURS,
  appointmentAppearsOnDay,
  calculatePortugalWorkHours,
  calculatePortugalWorkingHoursBetween,
  computeEasterSundayKey,
  countPortugalWorkingDaysBetween,
  getPortugalHolidayName,
  getWorkshopDailyCapacityHours,
  isPortugalHoliday,
  isPortugalWorkingDay,
  summarizePortugalWorkingSpan,
} from "@/domains/calendar/holidays-pt";
import { workshopIsoFromWallTime } from "@/domains/calendar/datetime";

describe("Portugal national holidays and workshop schedule (Seg-Sex 8h, Sáb 4h, Dom/Feriados 0h)", () => {
  it("computes Easter Sunday and movable Portuguese holidays accurately for 2026", () => {
    expect(computeEasterSundayKey(2026)).toBe("2026-04-05");
    expect(getPortugalHolidayName("2026-04-03")).toBe("Sexta-feira Santa");
    expect(getPortugalHolidayName("2026-04-05")).toBe("Domingo de Páscoa");
    expect(getPortugalHolidayName("2026-06-04")).toBe("Corpo de Deus");
  });

  it("identifies all fixed Portuguese holidays and daily workshop capacities", () => {
    expect(isPortugalHoliday("2026-12-01")).toBe(true);
    expect(getPortugalHolidayName("2026-12-01")).toBe("Restauração da Independência");
    expect(getPortugalHolidayName("2026-12-08")).toBe("Imaculada Conceição");
    expect(getPortugalHolidayName("2026-12-25")).toBe("Natal");
    expect(getPortugalHolidayName("2026-04-25")).toBe("Dia da Liberdade");
    expect(getPortugalHolidayName("2026-06-10")).toBe("Dia de Portugal");

    expect(isPortugalWorkingDay("2026-12-01")).toBe(false); // Feriado (terça)
    expect(getWorkshopDailyCapacityHours("2026-12-01")).toBe(0);

    expect(isPortugalWorkingDay("2026-12-02")).toBe(true); // Quarta útil
    expect(getWorkshopDailyCapacityHours("2026-12-02")).toBe(WORKDAY_HOURS);

    expect(isPortugalWorkingDay("2026-12-05")).toBe(true); // Sábado (09:00-13:00 = 4h)
    expect(getWorkshopDailyCapacityHours("2026-12-05")).toBe(SATURDAY_HOURS);

    expect(isPortugalWorkingDay("2026-08-15")).toBe(false); // Sábado mas é feriado (Assunção)
    expect(getWorkshopDailyCapacityHours("2026-08-15")).toBe(0);

    expect(isPortugalWorkingDay("2026-12-06")).toBe(false); // Domingo (encerrado)
    expect(getWorkshopDailyCapacityHours("2026-12-06")).toBe(0);
  });

  it("calculates weekly working hours (44h normal week, minus holidays)", () => {
    // Semana 30/11–06/12/2026 tem feriado a 01/12 (terça) => 4 dias úteis (32h) + sábado (4h) = 36h/baia
    expect(countPortugalWorkingDaysBetween("2026-11-30", "2026-12-06")).toBe(5);
    expect(calculatePortugalWorkingHoursBetween("2026-11-30", "2026-12-06")).toBe(36);

    // Semana 14/12–20/12/2026 sem feriados => 5 dias úteis (40h) + sábado (4h) = 44h/baia
    expect(countPortugalWorkingDaysBetween("2026-12-14", "2026-12-20")).toBe(6);
    expect(calculatePortugalWorkingHoursBetween("2026-12-14", "2026-12-20")).toBe(44);

    // Semana 10/08–16/08/2026 tem feriado ao sábado (15/08 Assunção) => 5 dias úteis (40h)
    expect(calculatePortugalWorkingHoursBetween("2026-08-10", "2026-08-16")).toBe(40);
  });

  it("computes Seg-Sex 8h, Sáb 4h, and Domingo/Feriado 0h across single and multi-day ranges", () => {
    const startIso = workshopIsoFromWallTime("2026-12-01", "08:30")!;
    const endIso = workshopIsoFromWallTime("2026-12-05", "13:00")!;

    const result = calculatePortugalWorkHours({
      startDateKey: "2026-12-01",
      endDateKey: "2026-12-05",
      startIso,
      endIso,
    });

    // 01/12 feriado (0h), 02+03+04/12 = 3*8h (24h), 05/12 sábado = 4h => 28h
    expect(result.hours).toBe(28);
    expect(result.summary.workingDays).toBe(4);
    expect(result.summary.weekdayWorkdays).toBe(3);
    expect(result.summary.saturdayWorkdays).toBe(1);
    expect(result.summary.holidays).toEqual([
      { dateKey: "2026-12-01", name: "Restauração da Independência" },
    ]);

    // Mesmo dia útil 08:30-17:30 (9h corridas com almoço) limita-se a 8h de trabalho/dia
    const sameDayFull = calculatePortugalWorkHours({
      startDateKey: "2026-12-02",
      endDateKey: "2026-12-02",
      startIso: workshopIsoFromWallTime("2026-12-02", "08:30")!,
      endIso: workshopIsoFromWallTime("2026-12-02", "17:30")!,
    });
    expect(sameDayFull.hours).toBe(8);

    // Sábado 09:00-13:00 = 4h (e se exceder, limita-se a 4h)
    const saturdayHalf = calculatePortugalWorkHours({
      startDateKey: "2026-12-05",
      endDateKey: "2026-12-05",
      startIso: workshopIsoFromWallTime("2026-12-05", "09:00")!,
      endIso: workshopIsoFromWallTime("2026-12-05", "13:00")!,
    });
    expect(saturdayHalf.hours).toBe(4);

    // Domingo = 0h por defeito (encerrado)
    const sundayClosed = calculatePortugalWorkHours({
      startDateKey: "2026-12-06",
      endDateKey: "2026-12-06",
      startIso: workshopIsoFromWallTime("2026-12-06", "09:00")!,
      endIso: workshopIsoFromWallTime("2026-12-06", "13:00")!,
    });
    expect(sundayClosed.hours).toBe(0);
    expect(sundayClosed.summary.sundayDays).toBe(1);

    // Feriado = 0h por defeito (encerrado)
    const holidayClosed = calculatePortugalWorkHours({
      startDateKey: "2026-12-01",
      endDateKey: "2026-12-01",
      startIso: workshopIsoFromWallTime("2026-12-01", "09:00")!,
      endIso: workshopIsoFromWallTime("2026-12-01", "17:30")!,
    });
    expect(holidayClosed.hours).toBe(0);

    // Resumo de 07/12 a 12/12 (08/12 é Imaculada Conceição) => 4 dias úteis (32h) + sábado (4h) = 36h
    const dec8Span = summarizePortugalWorkingSpan("2026-12-07", "2026-12-12");
    expect(dec8Span.workingDays).toBe(5);
    expect(dec8Span.hours).toBe(36);
  });

  it("hides multi-day appointments on Sundays and Portuguese holidays, showing only manual bookings on those days", () => {
    // Marcação multi-dia 07/12 a 09/12/2026 (08/12 é feriado Imaculada Conceição)
    const multiStart = workshopIsoFromWallTime("2026-12-07", "08:30")!;
    const multiEnd = workshopIsoFromWallTime("2026-12-09", "17:30")!;
    expect(appointmentAppearsOnDay(multiStart, multiEnd, "2026-12-07", "2026-12-07")).toBe(true);
    expect(appointmentAppearsOnDay(multiStart, multiEnd, "2026-12-07", "2026-12-08")).toBe(false);
    expect(appointmentAppearsOnDay(multiStart, multiEnd, "2026-12-07", "2026-12-09")).toBe(true);

    // Marcação multi-dia que atravessa domingo 11/12 (sex) a 14/12 (seg)
    const wkndStart = workshopIsoFromWallTime("2026-12-11", "08:30")!;
    const wkndEnd = workshopIsoFromWallTime("2026-12-14", "17:30")!;
    expect(appointmentAppearsOnDay(wkndStart, wkndEnd, "2026-12-11", "2026-12-12")).toBe(true); // Sábado
    expect(appointmentAppearsOnDay(wkndStart, wkndEnd, "2026-12-11", "2026-12-13")).toBe(false); // Domingo
    expect(appointmentAppearsOnDay(wkndStart, wkndEnd, "2026-12-11", "2026-12-14")).toBe(true); // Segunda

    // Marcação manual especificamente num domingo (13/12) ou num feriado (08/12) deve aparecer
    const manualSunStart = workshopIsoFromWallTime("2026-12-13", "09:00")!;
    const manualSunEnd = workshopIsoFromWallTime("2026-12-13", "13:00")!;
    expect(appointmentAppearsOnDay(manualSunStart, manualSunEnd, "2026-12-13", "2026-12-13")).toBe(true);

    const manualHolStart = workshopIsoFromWallTime("2026-12-08", "09:00")!;
    const manualHolEnd = workshopIsoFromWallTime("2026-12-08", "17:30")!;
    expect(appointmentAppearsOnDay(manualHolStart, manualHolEnd, "2026-12-08", "2026-12-08")).toBe(true);
  });
});
