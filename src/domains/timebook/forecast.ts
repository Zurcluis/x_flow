import {
  addCivilDays,
  civilDateFromKey,
  civilDateKey,
  startOfCivilWeek,
  todayWorkshopDateKey,
  workshopDateKey,
  workshopIsoFromWallTime,
  workshopMinutes,
} from "@/domains/calendar/datetime";
import {
  getWorkshopDailyCapacityHours,
  isPortugalHoliday,
  isSaturdayDay,
  isSundayDay,
  WORKDAY_HOURS,
} from "@/domains/calendar/holidays-pt";
import type { PanelProgress, PanelTimeBenchmark } from "@/domains/timebook/types";

export interface UrgentJobPreset {
  id: string;
  label: string;
  hours: number;
  category: string;
}

export const URGENT_JOB_PRESETS: readonly UrgentJobPreset[] = [
  { id: "headlights", label: "Óticas / Faróis", hours: 1.5, category: "PPF / Polimento" },
  { id: "chrome_delete", label: "Frisos em preto", hours: 3, category: "Chrome Delete" },
  { id: "mirrors", label: "Espelhos retrovisores", hours: 1.5, category: "Wrap / PPF" },
  { id: "roof_black", label: "Tejadilho em preto", hours: 2.5, category: "Wrap" },
  { id: "bumper", label: "Para-choques", hours: 4, category: "Wrap / PPF" },
];

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Janelas de trabalho da oficina (Europe/Lisbon):
 * - Seg-Sex: 08:30-12:30 (240m) + 13:30-17:30 (240m) = 8h
 * - Sábado:  09:00-13:00 (240m) = 4h
 */
function workingWindowsForDay(dateKey: string): Array<[number, number]> {
  if (getWorkshopDailyCapacityHours(dateKey) <= 0) return [];
  if (isSaturdayDay(dateKey)) return [[9 * 60, 13 * 60]];
  return [
    [8 * 60 + 30, 12 * 60 + 30],
    [13 * 60 + 30, 17 * 60 + 30],
  ];
}

function formatMinutesAsTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = Math.round(totalMinutes % 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export interface VehicleCompletionForecast {
  remainingHours: number;
  workdaysNeeded: number;
  completionDateKey: string;
  completionTime: string;
  completionIso: string | null;
  isToday: boolean;
  isTomorrow: boolean;
}

/**
 * Calcula quando é que uma viatura/trabalho termina a partir de `now`,
 * avançando apenas pelas horas úteis da oficina (Seg-Sex 8h, Sáb 4h, sem feriados).
 */
export function estimateVehicleCompletion(
  remainingHours: number,
  now: Date = new Date()
): VehicleCompletionForecast {
  const safeHours = Math.max(0, Number.isFinite(remainingHours) ? remainingHours : 0);
  const todayKey = todayWorkshopDateKey(now);
  const tomorrowKey = civilDateKey(addCivilDays(civilDateFromKey(todayKey), 1));
  const nowMinutes = workshopMinutes(now);

  if (safeHours <= 0) {
    return {
      remainingHours: 0,
      workdaysNeeded: 0,
      completionDateKey: todayKey,
      completionTime: formatMinutesAsTime(nowMinutes),
      completionIso: now.toISOString(),
      isToday: true,
      isTomorrow: false,
    };
  }

  let minutesLeft = Math.round(safeHours * 60);
  let cursorKey = todayKey;
  let workdaysUsed = 0;

  for (let guard = 0; guard < 180; guard++) {
    const windows = workingWindowsForDay(cursorKey);
    let usedToday = false;

    for (const [startMin, endMin] of windows) {
      const effectiveStart = cursorKey === todayKey ? Math.max(startMin, nowMinutes) : startMin;
      if (effectiveStart >= endMin) continue;

      usedToday = true;
      const available = endMin - effectiveStart;
      if (minutesLeft <= available) {
        const finishMin = effectiveStart + minutesLeft;
        const completionTime = formatMinutesAsTime(finishMin);
        return {
          remainingHours: round1(safeHours),
          workdaysNeeded: workdaysUsed + 1,
          completionDateKey: cursorKey,
          completionTime,
          completionIso: workshopIsoFromWallTime(cursorKey, completionTime),
          isToday: cursorKey === todayKey,
          isTomorrow: cursorKey === tomorrowKey,
        };
      }
      minutesLeft -= available;
    }

    if (usedToday) workdaysUsed += 1;
    cursorKey = civilDateKey(addCivilDays(civilDateFromKey(cursorKey), 1));
  }

  return {
    remainingHours: round1(safeHours),
    workdaysNeeded: workdaysUsed,
    completionDateKey: cursorKey,
    completionTime: "17:30",
    completionIso: workshopIsoFromWallTime(cursorKey, "17:30"),
    isToday: false,
    isTomorrow: false,
  };
}

export type RemainingEstimateSource = "timebook_panels" | "work_order_estimate" | "none";

export interface RemainingHoursEstimate {
  remainingHours: number;
  source: RemainingEstimateSource;
  matchedPanelsCount: number;
  totalRemainingPanelsCount: number;
}

/**
 * Estima as horas restantes de uma viatura:
 * 1) Se existirem benchmarks por peça no Time Book para o modelo/serviço,
 *    soma a mediana das peças por concluir (descontando o tempo já registado nelas).
 * 2) Caso contrário, usa `estimatedHours - loggedHours` da obra/marcação.
 */
export function estimateRemainingHoursForVehicle(params: {
  panelCodes: string[];
  progress: PanelProgress[];
  benchmarkParts: PanelTimeBenchmark[];
  estimatedHours: number;
}): RemainingHoursEstimate {
  const { panelCodes, progress, benchmarkParts, estimatedHours } = params;
  const progressMap = new Map(progress.map((p) => [p.panelCode, p]));
  const partMap = new Map(benchmarkParts.map((p) => [p.panelCode, p.medianMinutes]));

  const remainingCodes = panelCodes.filter(
    (code) => progressMap.get(code)?.status !== "completed"
  );

  if (remainingCodes.length === 0 && panelCodes.length > 0) {
    return {
      remainingHours: 0,
      source: "timebook_panels",
      matchedPanelsCount: 0,
      totalRemainingPanelsCount: 0,
    };
  }

  let matchedCount = 0;
  let remainingMinutesFromBook = 0;

  for (const code of remainingCodes) {
    const medianMin = partMap.get(code);
    if (medianMin && medianMin > 0) {
      matchedCount += 1;
      const loggedMin = progressMap.get(code)?.totalMinutes ?? 0;
      remainingMinutesFromBook += Math.max(0, medianMin - loggedMin);
    }
  }

  if (matchedCount > 0 && matchedCount === remainingCodes.length) {
    return {
      remainingHours: round1(remainingMinutesFromBook / 60),
      source: "timebook_panels",
      matchedPanelsCount: matchedCount,
      totalRemainingPanelsCount: remainingCodes.length,
    };
  }

  const totalLoggedHours =
    progress.reduce((sum, item) => sum + item.totalMinutes, 0) / 60;

  if (estimatedHours > 0) {
    return {
      remainingHours: round1(Math.max(0, estimatedHours - totalLoggedHours)),
      source: "work_order_estimate",
      matchedPanelsCount: matchedCount,
      totalRemainingPanelsCount: remainingCodes.length,
    };
  }

  if (matchedCount > 0) {
    return {
      remainingHours: round1(remainingMinutesFromBook / 60),
      source: "timebook_panels",
      matchedPanelsCount: matchedCount,
      totalRemainingPanelsCount: remainingCodes.length,
    };
  }

  return {
    remainingHours: 0,
    source: "none",
    matchedPanelsCount: 0,
    totalRemainingPanelsCount: remainingCodes.length,
  };
}

// ─── Capacidade Semanal & Encaixe de Urgências ───────────────────────────────

export interface ScheduleAppointmentItem {
  id: string;
  label: string;
  status: string;
  startTime: string;
  endTime: string;
  estimatedHours: number;
}

export interface DayCapacitySlot {
  dateKey: string;
  capacityHours: number;
  bookedHours: number;
  freeHours: number;
  remainingFreeFromNowHours: number;
  isPast: boolean;
  isToday: boolean;
  isHoliday: boolean;
  jobs: Array<{ id: string; label: string; hours: number; status: string }>;
}

export interface WeeklyForecastSummary {
  weekStartKey: string;
  weekEndKey: string;
  totalCapacityHours: number;
  allocatedHours: number;
  freeHours: number;
  remainingCapacityFromNowHours: number;
  remainingFreeFromNowHours: number;
  occupancyPercentage: number;
  days: DayCapacitySlot[];
}

export interface UrgentJobFitResult {
  urgentHours: number;
  fitsInWeek: boolean;
  suggestedDayKey: string | null;
  suggestedMode: "single_day" | "split_days" | "no_fit";
  freeAfterFitHours: number;
  deficitHours: number;
}

/** Segunda-feira da semana (YYYY-MM-DD) no fuso da oficina. */
export function weekMondayKey(dateKey: string): string {
  return civilDateKey(startOfCivilWeek(civilDateFromKey(dateKey)));
}

function allocateAppointmentHoursByDay(
  appt: ScheduleAppointmentItem,
  dayKeys: string[]
): Map<string, number> {
  const result = new Map<string, number>();
  const startDate = new Date(appt.startTime);
  const endDate = new Date(appt.endTime);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return result;

  const startKey = workshopDateKey(startDate);
  const endKey = workshopDateKey(endDate);
  const totalEst = Math.max(0, Number(appt.estimatedHours) || 0);
  if (totalEst <= 0) return result;

  // Marcação num único dia: atribui tudo a esse dia.
  if (startKey === endKey) {
    if (dayKeys.includes(startKey)) {
      result.set(startKey, round2(totalEst));
    }
    return result;
  }

  // Marcação multi-dia: distribui proporcionalmente pela capacidade dos dias cobertos.
  const allStartParts = civilDateFromKey(startKey);
  const weights: Array<{ key: string; weight: number }> = [];
  let totalWeight = 0;

  for (let i = 0; i < 60; i++) {
    const key = civilDateKey(addCivilDays(allStartParts, i));
    if (key > endKey) break;
    // Se termina às 00:00 desse dia, não ocupa esse dia.
    if (key === endKey && workshopMinutes(endDate) === 0) break;
    const cap = getWorkshopDailyCapacityHours(key);
    if (cap > 0) {
      weights.push({ key, weight: cap });
      totalWeight += cap;
    }
  }

  if (totalWeight <= 0) return result;
  for (const item of weights) {
    if (dayKeys.includes(item.key)) {
      result.set(item.key, round2((totalEst * item.weight) / totalWeight));
    }
  }
  return result;
}

function remainingCapacityToday(todayKey: string, now: Date): number {
  const windows = workingWindowsForDay(todayKey);
  const nowMin = workshopMinutes(now);
  let mins = 0;
  for (const [startMin, endMin] of windows) {
    const eff = Math.max(startMin, nowMin);
    if (eff < endMin) mins += endMin - eff;
  }
  return round1(mins / 60);
}

/**
 * Calcula a ocupação da semana (Seg-Sáb) a partir das marcações da Agenda.
 */
export function buildWeeklyForecast(
  weekStartKey: string,
  appointments: ScheduleAppointmentItem[],
  now: Date = new Date()
): WeeklyForecastSummary {
  const monday = weekMondayKey(weekStartKey);
  const mondayParts = civilDateFromKey(monday);
  const todayKey = todayWorkshopDateKey(now);

  // Seg a Sáb (6 dias; Domingo é sempre encerrado)
  const dayKeys = Array.from({ length: 6 }, (_, i) =>
    civilDateKey(addCivilDays(mondayParts, i))
  );
  const weekEndKey = civilDateKey(addCivilDays(mondayParts, 6));

  const validAppts = appointments.filter(
    (a) => a.status !== "cancelled" && a.status !== "no_show" && a.estimatedHours > 0
  );

  const dayMap = new Map<string, DayCapacitySlot>();
  for (const key of dayKeys) {
    const cap = getWorkshopDailyCapacityHours(key);
    dayMap.set(key, {
      dateKey: key,
      capacityHours: cap,
      bookedHours: 0,
      freeHours: cap,
      remainingFreeFromNowHours: key < todayKey ? 0 : key === todayKey ? Math.min(cap, remainingCapacityToday(key, now)) : cap,
      isPast: key < todayKey,
      isToday: key === todayKey,
      isHoliday: !isSundayDay(key) && isPortugalHoliday(key),
      jobs: [],
    });
  }

  for (const appt of validAppts) {
    const perDay = allocateAppointmentHoursByDay(appt, dayKeys);
    for (const [dayKey, hours] of perDay) {
      const slot = dayMap.get(dayKey);
      if (!slot || hours <= 0) continue;
      slot.bookedHours = round1(slot.bookedHours + hours);
      slot.jobs.push({
        id: appt.id,
        label: appt.label,
        hours: round1(hours),
        status: appt.status,
      });
    }
  }

  let totalCapacityHours = 0;
  let allocatedHours = 0;
  let remainingCapacityFromNowHours = 0;
  let remainingFreeFromNowHours = 0;

  const days: DayCapacitySlot[] = [];
  for (const key of dayKeys) {
    const slot = dayMap.get(key)!;
    slot.freeHours = Math.max(0, round1(slot.capacityHours - slot.bookedHours));
    if (slot.isPast) {
      slot.remainingFreeFromNowHours = 0;
    } else if (slot.isToday) {
      const capLeft = remainingCapacityToday(key, now);
      // Assume que o trabalho marcado no dia consome proporcionalmente ou reduz a folga do dia.
      slot.remainingFreeFromNowHours = Math.max(0, round1(Math.min(capLeft, slot.freeHours)));
      remainingCapacityFromNowHours = round1(remainingCapacityFromNowHours + capLeft);
      remainingFreeFromNowHours = round1(remainingFreeFromNowHours + slot.remainingFreeFromNowHours);
    } else {
      slot.remainingFreeFromNowHours = slot.freeHours;
      remainingCapacityFromNowHours = round1(remainingCapacityFromNowHours + slot.capacityHours);
      remainingFreeFromNowHours = round1(remainingFreeFromNowHours + slot.freeHours);
    }

    totalCapacityHours = round1(totalCapacityHours + slot.capacityHours);
    allocatedHours = round1(allocatedHours + slot.bookedHours);
    days.push(slot);
  }

  const freeHours = Math.max(0, round1(totalCapacityHours - allocatedHours));
  const occupancyPercentage =
    totalCapacityHours > 0
      ? Math.min(100, Math.round((allocatedHours / totalCapacityHours) * 100))
      : 0;

  return {
    weekStartKey: monday,
    weekEndKey,
    totalCapacityHours,
    allocatedHours,
    freeHours,
    remainingCapacityFromNowHours,
    remainingFreeFromNowHours,
    occupancyPercentage,
    days,
  };
}

/**
 * Avalia se um trabalho de urgência (ex.: ótica 1,5h ou frisos 3h) cabe na semana.
 */
export function simulateUrgentJobFit(
  week: WeeklyForecastSummary,
  urgentHours: number
): UrgentJobFitResult {
  const safeHours = Math.max(0, round1(Number.isFinite(urgentHours) ? urgentHours : 0));
  if (safeHours <= 0) {
    return {
      urgentHours: 0,
      fitsInWeek: true,
      suggestedDayKey: week.days.find((d) => !d.isPast && d.remainingFreeFromNowHours > 0)?.dateKey ?? null,
      suggestedMode: "single_day",
      freeAfterFitHours: week.remainingFreeFromNowHours,
      deficitHours: 0,
    };
  }

  const singleDay = week.days.find(
    (d) => !d.isPast && d.remainingFreeFromNowHours >= safeHours
  );

  if (singleDay) {
    return {
      urgentHours: safeHours,
      fitsInWeek: true,
      suggestedDayKey: singleDay.dateKey,
      suggestedMode: "single_day",
      freeAfterFitHours: round1(week.remainingFreeFromNowHours - safeHours),
      deficitHours: 0,
    };
  }

  if (week.remainingFreeFromNowHours >= safeHours) {
    const firstAvailable = week.days.find(
      (d) => !d.isPast && d.remainingFreeFromNowHours > 0
    );
    return {
      urgentHours: safeHours,
      fitsInWeek: true,
      suggestedDayKey: firstAvailable?.dateKey ?? null,
      suggestedMode: "split_days",
      freeAfterFitHours: round1(week.remainingFreeFromNowHours - safeHours),
      deficitHours: 0,
    };
  }

  return {
    urgentHours: safeHours,
    fitsInWeek: false,
    suggestedDayKey: null,
    suggestedMode: "no_fit",
    freeAfterFitHours: 0,
    deficitHours: round1(safeHours - week.remainingFreeFromNowHours),
  };
}

export { WORKDAY_HOURS };
