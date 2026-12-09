import {
  addCivilDays,
  civilDateFromKey,
  civilDateKey,
  durationHoursBetween,
  itemCoversDay,
  parseDateKey,
  resolveInclusiveDaySpan,
} from "./datetime";

export const WORKDAY_HOURS = 8;
export const SATURDAY_HOURS = 4;

const FIXED_PORTUGAL_HOLIDAYS: ReadonlyArray<{
  monthDay: string;
  name: string;
}> = [
  { monthDay: "01-01", name: "Ano Novo" },
  { monthDay: "04-25", name: "Dia da Liberdade" },
  { monthDay: "05-01", name: "Dia do Trabalhador" },
  { monthDay: "06-10", name: "Dia de Portugal" },
  { monthDay: "08-15", name: "Assunção de Nossa Senhora" },
  { monthDay: "10-05", name: "Implantação da República" },
  { monthDay: "11-01", name: "Todos os Santos" },
  { monthDay: "12-01", name: "Restauração da Independência" },
  { monthDay: "12-08", name: "Imaculada Conceição" },
  { monthDay: "12-25", name: "Natal" },
];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Algoritmo gregoriano para calcular o Domingo de Páscoa de qualquer ano. */
export function computeEasterSundayKey(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

const holidayCache = new Map<number, Map<string, string>>();

export function getPortugalHolidaysMap(year: number): Map<string, string> {
  const cached = holidayCache.get(year);
  if (cached) return cached;

  const map = new Map<string, string>();
  for (const item of FIXED_PORTUGAL_HOLIDAYS) {
    map.set(`${year}-${item.monthDay}`, item.name);
  }

  const easterKey = computeEasterSundayKey(year);
  const easterDate = civilDateFromKey(easterKey);
  map.set(civilDateKey(addCivilDays(easterDate, -2)), "Sexta-feira Santa");
  map.set(easterKey, "Domingo de Páscoa");
  map.set(civilDateKey(addCivilDays(easterDate, 60)), "Corpo de Deus");

  holidayCache.set(year, map);
  return map;
}

export function getPortugalHolidayName(dateKey: string): string | null {
  const parsed = parseDateKey(dateKey);
  if (!parsed) return null;
  return getPortugalHolidaysMap(parsed.year).get(dateKey) ?? null;
}

export function isPortugalHoliday(dateKey: string): boolean {
  return getPortugalHolidayName(dateKey) !== null;
}

export function isSundayDay(dateKey: string): boolean {
  const parsed = parseDateKey(dateKey);
  if (!parsed) return false;
  return civilDateFromKey(dateKey).getUTCDay() === 0;
}

export function isSaturdayDay(dateKey: string): boolean {
  const parsed = parseDateKey(dateKey);
  if (!parsed) return false;
  return civilDateFromKey(dateKey).getUTCDay() === 6;
}

export function isWeekendDay(dateKey: string): boolean {
  return isSundayDay(dateKey) || isSaturdayDay(dateKey);
}

/**
 * Capacidade diária da oficina em Portugal (X-Motion):
 * - Segunda a Sexta (08:30-17:30): 8h
 * - Sábado (09:00-13:00): 4h
 * - Domingo e feriados nacionais de Portugal: 0h (encerrado)
 */
export function getWorkshopDailyCapacityHours(dateKey: string): number {
  if (!parseDateKey(dateKey)) return 0;
  if (isPortugalHoliday(dateKey) || isSundayDay(dateKey)) return 0;
  if (isSaturdayDay(dateKey)) return SATURDAY_HOURS;
  return WORKDAY_HOURS;
}

export function isPortugalWorkingDay(dateKey: string): boolean {
  return getWorkshopDailyCapacityHours(dateKey) > 0;
}

export interface WorkingDaySpanSummary {
  totalCalendarDays: number;
  workingDays: number;
  weekdayWorkdays: number;
  saturdayWorkdays: number;
  sundayDays: number;
  weekendDays: number;
  holidays: Array<{ dateKey: string; name: string }>;
  hours: number;
}

export function summarizePortugalWorkingSpan(
  startDateKey: string,
  endDateKey: string
): WorkingDaySpanSummary {
  const safeEnd = endDateKey >= startDateKey ? endDateKey : startDateKey;
  if (!parseDateKey(startDateKey) || !parseDateKey(safeEnd)) {
    return {
      totalCalendarDays: 0,
      workingDays: 0,
      weekdayWorkdays: 0,
      saturdayWorkdays: 0,
      sundayDays: 0,
      weekendDays: 0,
      holidays: [],
      hours: 0,
    };
  }

  let cursor = civilDateFromKey(startDateKey);
  const endDate = civilDateFromKey(safeEnd);
  let totalCalendarDays = 0;
  let workingDays = 0;
  let weekdayWorkdays = 0;
  let saturdayWorkdays = 0;
  let sundayDays = 0;
  let weekendDays = 0;
  let hours = 0;
  const holidays: Array<{ dateKey: string; name: string }> = [];

  // Limite defensivo de 366 dias
  while (cursor.getTime() <= endDate.getTime() && totalCalendarDays < 366) {
    const key = civilDateKey(cursor);
    totalCalendarDays += 1;
    const holidayName = getPortugalHolidayName(key);
    if (isWeekendDay(key)) {
      weekendDays += 1;
    }

    if (holidayName) {
      holidays.push({ dateKey: key, name: holidayName });
    } else if (isSundayDay(key)) {
      sundayDays += 1;
    } else if (isSaturdayDay(key)) {
      saturdayWorkdays += 1;
      workingDays += 1;
      hours += SATURDAY_HOURS;
    } else {
      weekdayWorkdays += 1;
      workingDays += 1;
      hours += WORKDAY_HOURS;
    }
    cursor = addCivilDays(cursor, 1);
  }

  return {
    totalCalendarDays,
    workingDays,
    weekdayWorkdays,
    saturdayWorkdays,
    sundayDays,
    weekendDays,
    holidays,
    hours,
  };
}

export function countPortugalWorkingDaysBetween(
  startDateKey: string,
  endDateKey: string
): number {
  return summarizePortugalWorkingSpan(startDateKey, endDateKey).workingDays;
}

export function calculatePortugalWorkingHoursBetween(
  startDateKey: string,
  endDateKey: string
): number {
  return summarizePortugalWorkingSpan(startDateKey, endDateKey).hours;
}

/**
 * Calcula as horas de trabalho previstas:
 * - Segunda a Sexta (08:30-17:30): 8h/dia
 * - Sábado (09:00-13:00): 4h/dia
 * - Domingos e feriados nacionais de Portugal: 0h por defeito (encerrado)
 * - No mesmo dia com horário, respeita a duração limitada à capacidade do dia (8h Seg-Sex, 4h Sáb, 0h Dom/feriado).
 */
export function calculatePortugalWorkHours(params: {
  startDateKey: string;
  endDateKey: string;
  startIso: string;
  endIso: string;
  allDay?: boolean;
}): {
  hours: number;
  summary: WorkingDaySpanSummary;
} {
  const summary = summarizePortugalWorkingSpan(params.startDateKey, params.endDateKey);
  const isSingleDay = params.endDateKey <= params.startDateKey;

  if (!isSingleDay || params.allDay) {
    return {
      hours: summary.hours,
      summary,
    };
  }

  const dailyCapacity = getWorkshopDailyCapacityHours(params.startDateKey);
  if (dailyCapacity <= 0) {
    return {
      hours: 0,
      summary,
    };
  }

  const rawDuration = durationHoursBetween(params.startIso, params.endIso);
  const capped = Math.max(0.5, Math.min(dailyCapacity, Math.round(rawDuration * 100) / 100));
  return {
    hours: capped,
    summary,
  };
}

/**
 * Indica se uma marcação deve ser exibida no dia `dayKey` do calendário:
 * - Em dias úteis (Seg-Sex + Sáb não feriado), aparece sempre que o intervalo cubra o dia.
 * - Em domingos e feriados de Portugal, não aparece por arrastamento de marcações multi-dia;
 *   apenas aparece se tiver sido marcada manualmente nesse(s) dia(s) sem dias úteis no intervalo.
 */
export function appointmentAppearsOnDay(
  startIso: string | undefined,
  endIso: string | undefined,
  fallbackDate: string,
  dayKey: string
): boolean {
  if (!itemCoversDay(startIso, endIso, fallbackDate, dayKey)) return false;
  if (isPortugalWorkingDay(dayKey)) return true;
  const span = resolveInclusiveDaySpan(startIso, endIso, fallbackDate);
  return summarizePortugalWorkingSpan(span.startKey, span.endKey).workingDays === 0;
}
