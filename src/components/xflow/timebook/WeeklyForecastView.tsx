"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  Zap,
  ExternalLink,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getWeeklyForecastAction } from "@/app/actions/timebook";
import {
  addCivilDays,
  civilDateFromKey,
  civilDateKey,
  todayWorkshopDateKey,
} from "@/domains/calendar/datetime";
import {
  simulateUrgentJobFit,
  URGENT_JOB_PRESETS,
  weekMondayKey,
  type WeeklyForecastSummary,
} from "@/domains/timebook/forecast";
import type { VehicleTimeBookModel } from "@/domains/timebook/types";
import { replaceUrlParams } from "@/components/xflow/timebook/format";

const DAY_FORMATTER = new Intl.DateTimeFormat("pt-PT", {
  weekday: "short",
  day: "2-digit",
  month: "short",
  timeZone: "UTC",
});

function formatDayKey(dateKey: string): string {
  return DAY_FORMATTER.format(civilDateFromKey(dateKey));
}

function formatHoursLabel(hours: number): string {
  const rounded = Math.round(hours * 10) / 10;
  return `${rounded}h`;
}

export function WeeklyForecastView({
  initialForecast,
  benchmarkModels,
}: {
  initialForecast: WeeklyForecastSummary;
  benchmarkModels: VehicleTimeBookModel[];
}) {
  const [forecast, setForecast] = useState<WeeklyForecastSummary>(initialForecast);
  const [urgentHours, setUrgentHours] = useState<number>(1.5);
  const [urgentLabel, setUrgentLabel] = useState<string>("Óticas / Faróis");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fit = simulateUrgentJobFit(forecast, urgentHours);

  const loadWeek = async (targetDateKey: string) => {
    setLoading(true);
    setError(null);
    const res = await getWeeklyForecastAction(targetDateKey);
    setLoading(false);
    if (!res.ok || !res.forecast) {
      setError(res.error ?? "Não foi possível carregar a semana.");
      return;
    }
    setForecast(res.forecast);
    replaceUrlParams({ week: res.forecast.weekStartKey });
  };

  const shiftWeek = (deltaDays: number) => {
    const next = civilDateKey(addCivilDays(civilDateFromKey(forecast.weekStartKey), deltaDays));
    loadWeek(next);
  };

  const saturday = forecast.days[5];
  const weekRangeLabel = `${formatDayKey(forecast.weekStartKey)} — ${formatDayKey(
    saturday?.dateKey ?? forecast.weekStartKey
  )}`;

  return (
    <div className="flex flex-col gap-6">
      {/* Navegação da semana */}
      <div className="flex flex-col justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#101314] p-4 sm:flex-row sm:items-center">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8a9092]">
            Capacidade semanal da oficina
          </span>
          <div className="mt-0.5 flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[#d3a548]" />
            <h2 className="text-base font-bold capitalize text-[#f1ede5]">{weekRangeLabel}</h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={loading}
            onClick={() => shiftWeek(-7)}
            aria-label="Semana anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={loading}
            onClick={() => loadWeek(weekMondayKey(todayWorkshopDateKey()))}
          >
            Esta semana
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={loading}
            onClick={() => shiftWeek(7)}
            aria-label="Próxima semana"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Link
            href="/calendar"
            className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-white/10 bg-[#15191a] px-3 text-xs font-medium text-[#a9adae] hover:border-white/20 hover:text-[#f1ede5]"
          >
            <span>Abrir Agenda</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-sm border border-[#f05a50]/30 bg-[#f05a50]/10 px-4 py-2.5 text-xs text-[#f05a50]"
        >
          {error}
        </div>
      )}

      {/* KPIs da semana */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="border-white/[0.08] bg-[#101314] p-4">
          <span className="text-[11px] font-bold uppercase text-[#8a9092]">
            Capacidade útil da semana
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-[#f1ede5]">
              {formatHoursLabel(forecast.totalCapacityHours)}
            </span>
            <span className="text-xs text-[#8a9092]">Seg–Sex 8h · Sáb 4h</span>
          </div>
        </Card>

        <Card className="border-white/[0.08] bg-[#101314] p-4">
          <span className="text-[11px] font-bold uppercase text-[#8a9092]">
            Marcado na Agenda
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-[#f7d46d]">
              {formatHoursLabel(forecast.allocatedHours)}
            </span>
            <span className="text-xs text-[#a9adae]">({forecast.occupancyPercentage}% ocupado)</span>
          </div>
        </Card>

        <Card className="border-white/[0.08] bg-[#101314] p-4">
          <span className="text-[11px] font-bold uppercase text-[#8a9092]">
            Tempo livre (desde agora)
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`font-mono text-2xl font-bold ${
                forecast.remainingFreeFromNowHours > 0 ? "text-[#68a46b]" : "text-[#f05a50]"
              }`}
            >
              {formatHoursLabel(forecast.remainingFreeFromNowHours)}
            </span>
            <span className="text-xs text-[#8a9092]">
              ({formatHoursLabel(forecast.freeHours)} na semana inteira)
            </span>
          </div>
        </Card>
      </div>

      {/* Simulador de Trabalho de Urgência */}
      <Card className="border-white/[0.08] bg-[#101314] p-5">
        <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-[#d3a548]" />
            <h3 className="text-base font-bold text-[#f1ede5]">
              Simulador de urgência — Cabe esta semana?
            </h3>
          </div>
          <span className="text-xs text-[#8a9092]">
            Escolhe um serviço rápido, um benchmark do Time Book ou indica as horas
          </span>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="flex flex-col gap-4 lg:col-span-7">
            {/* Presets rápidos */}
            <div className="flex flex-wrap gap-2">
              {URGENT_JOB_PRESETS.map((preset) => {
                const active =
                  urgentLabel === preset.label && Math.abs(urgentHours - preset.hours) < 0.01;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setUrgentLabel(preset.label);
                      setUrgentHours(preset.hours);
                    }}
                    className={`rounded-sm border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? "border-[#d3a548] bg-[#d3a548]/20 text-[#f7d46d]"
                        : "border-white/10 bg-[#15191a] text-[#a9adae] hover:border-white/20 hover:text-[#f1ede5]"
                    }`}
                  >
                    {preset.label}{" "}
                    <span className="font-mono text-[11px] opacity-80">
                      ({formatHoursLabel(preset.hours)})
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <label htmlFor="urgent-hours-input" className="text-[11px] text-[#8a9092]">
                  Duração estimada (horas)
                </label>
                <input
                  id="urgent-hours-input"
                  type="number"
                  min={0.5}
                  max={40}
                  step={0.5}
                  value={urgentHours}
                  onChange={(e) => {
                    setUrgentLabel("Trabalho personalizado");
                    setUrgentHours(Math.max(0, Number(e.target.value) || 0));
                  }}
                  className="h-9 rounded-sm border border-white/10 bg-[#15191a] px-3 font-mono text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]"
                />
              </div>

              {benchmarkModels.length > 0 && (
                <div className="flex flex-col gap-1">
                  <label htmlFor="urgent-benchmark-select" className="text-[11px] text-[#8a9092]">
                    Ou usar mediana do Time Book
                  </label>
                  <select
                    id="urgent-benchmark-select"
                    defaultValue=""
                    onChange={(e) => {
                      const model = benchmarkModels.find((m) => m.id === e.target.value);
                      if (!model) return;
                      const hrs = model.totalMedianHours || model.totalEstimatedHours;
                      if (hrs > 0) {
                        setUrgentLabel(`${model.make} ${model.model} (${model.serviceCategory})`);
                        setUrgentHours(hrs);
                      }
                    }}
                    className="h-9 rounded-sm border border-white/10 bg-[#15191a] px-3 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]"
                  >
                    <option value="">Selecionar modelo do Time Book...</option>
                    {benchmarkModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.make} {m.model} · {m.serviceCategory} (
                        {formatHoursLabel(m.totalMedianHours || m.totalEstimatedHours)})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Veredicto */}
          <div
            className={`flex flex-col justify-between gap-3 rounded-md border p-4 lg:col-span-5 ${
              fit.fitsInWeek
                ? "border-[#68a46b]/35 bg-[#68a46b]/10"
                : "border-[#f05a50]/35 bg-[#f05a50]/10"
            }`}
          >
            <div className="flex items-start gap-2.5">
              {fit.fitsInWeek ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#68a46b]" />
              ) : (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#f05a50]" />
              )}
              <div>
                <span className="block text-sm font-bold text-[#f1ede5]">
                  {fit.fitsInWeek ? "Cabe nesta semana" : "Não cabe sem reagendar"}
                </span>
                <p className="mt-1 text-xs text-[#a9adae]">
                  {fit.fitsInWeek ? (
                    fit.suggestedMode === "single_day" && fit.suggestedDayKey ? (
                      <>
                        <strong className="text-[#f1ede5]">{urgentLabel}</strong> (
                        {formatHoursLabel(fit.urgentHours)}) encaixa num único dia a partir de{" "}
                        <strong className="capitalize text-[#68a46b]">
                          {formatDayKey(fit.suggestedDayKey)}
                        </strong>
                        .
                      </>
                    ) : (
                      <>
                        <strong className="text-[#f1ede5]">{urgentLabel}</strong> (
                        {formatHoursLabel(fit.urgentHours)}) cabe repartido pelos espaços livres da
                        semana.
                      </>
                    )
                  ) : (
                    <>
                      Faltam{" "}
                      <strong className="font-mono text-[#f05a50]">
                        {formatHoursLabel(fit.deficitHours)}
                      </strong>{" "}
                      para encaixar <strong className="text-[#f1ede5]">{urgentLabel}</strong> (
                      {formatHoursLabel(fit.urgentHours)}) nesta semana.
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-white/[0.08] pt-2.5 text-xs">
              <span className="text-[#8a9092]">
                {fit.fitsInWeek ? "Folga após encaixe:" : "Disponível desde agora:"}
              </span>
              <span className="font-mono font-bold text-[#f1ede5]">
                {fit.fitsInWeek
                  ? formatHoursLabel(fit.freeAfterFitHours)
                  : formatHoursLabel(forecast.remainingFreeFromNowHours)}
              </span>
            </div>
          </div>
        </div>
      </Card>

      {/* Mapa dia a dia */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {forecast.days.map((day) => {
          const pct =
            day.capacityHours > 0
              ? Math.min(100, Math.round((day.bookedHours / day.capacityHours) * 100))
              : 0;
          const isSuggested = fit.fitsInWeek && fit.suggestedDayKey === day.dateKey;

          return (
            <Card
              key={day.dateKey}
              className={`flex flex-col gap-3 border p-4 ${
                isSuggested
                  ? "border-[#68a46b]/50 bg-[#101314]"
                  : day.isToday
                    ? "border-[#d3a548]/40 bg-[#101314]"
                    : "border-white/[0.08] bg-[#101314]"
              } ${day.isPast ? "opacity-60" : ""}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold capitalize text-[#f1ede5]">
                    {formatDayKey(day.dateKey)}
                  </span>
                  {day.isToday && (
                    <Badge
                      variant="outline"
                      className="border-[#d3a548]/40 bg-[#d3a548]/15 text-[10px] text-[#f7d46d]"
                    >
                      Hoje
                    </Badge>
                  )}
                  {isSuggested && (
                    <Badge
                      variant="outline"
                      className="border-[#68a46b]/40 bg-[#68a46b]/15 text-[10px] text-[#68a46b]"
                    >
                      Encaixe
                    </Badge>
                  )}
                  {day.isHoliday && (
                    <Badge
                      variant="outline"
                      className="border-white/10 bg-[#15191a] text-[10px] text-[#8a9092]"
                    >
                      Feriado
                    </Badge>
                  )}
                </div>
                <span className="font-mono text-xs text-[#a9adae]">
                  {formatHoursLabel(day.bookedHours)} / {formatHoursLabel(day.capacityHours)}
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className={`h-full transition-all ${
                    day.bookedHours > day.capacityHours
                      ? "bg-[#f05a50]"
                      : pct >= 85
                        ? "bg-[#d3a548]"
                        : "bg-[#68a46b]"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#8a9092]">
                  {day.isPast ? "Dia passado" : "Disponível:"}
                </span>
                <span
                  className={`font-mono font-semibold ${
                    day.remainingFreeFromNowHours > 0 ? "text-[#68a46b]" : "text-[#8a9092]"
                  }`}
                >
                  {day.isPast ? "—" : formatHoursLabel(day.remainingFreeFromNowHours)}
                </span>
              </div>

              {day.jobs.length > 0 ? (
                <ul className="flex flex-col gap-1 border-t border-white/[0.06] pt-2">
                  {day.jobs.map((job) => (
                    <li
                      key={`${day.dateKey}-${job.id}`}
                      className="flex items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="truncate text-[#a9adae]">{job.label}</span>
                      <span className="shrink-0 font-mono text-[#f7d46d]">
                        {formatHoursLabel(job.hours)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="border-t border-white/[0.06] pt-2 text-[11px] text-[#8a9092]">
                  {day.capacityHours === 0 ? "Oficina encerrada" : "Sem marcações"}
                </p>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
