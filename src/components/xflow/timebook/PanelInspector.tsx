"use client";

import React, { useEffect, useState } from "react";
import {
  Play,
  Square,
  Plus,
  CheckCircle2,
  RotateCcw,
  Trash2,
  Clock,
  AlertCircle,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PHASE_NAMES } from "@/domains/timebook/benchmarks";
import { panelLabel } from "@/domains/timebook/panels";
import type { PanelPhaseKey, PanelProgress } from "@/domains/timebook/types";
import {
  formatDateTime,
  formatElapsed,
  formatMinutes,
} from "@/components/xflow/timebook/format";

const SELECTABLE_PHASES: PanelPhaseKey[] = [
  "application",
  "prep_decontamination",
  "disassembly",
  "film_cutting",
  "assembly",
  "thermal_cure",
  "detailing_finish",
  "quality_control",
];

interface PanelInspectorProps {
  panelCode: string;
  progress?: PanelProgress;
  serverNow: string;
  busy: boolean;
  error: string | null;
  onStartTimer: (panelCode: string, phaseKey: PanelPhaseKey) => Promise<void>;
  onStopTimer: (entryId: string) => Promise<void>;
  onAddManual: (
    panelCode: string,
    phaseKey: PanelPhaseKey,
    minutes: number,
    notes?: string
  ) => Promise<boolean>;
  onDeleteEntry: (entryId: string) => Promise<void>;
  onToggleComplete: (panelCode: string, completed: boolean) => Promise<void>;
}

function StatusBadge({ status, running }: { status: PanelProgress["status"]; running: boolean }) {
  if (status === "completed") {
    return (
      <Badge
        variant="outline"
        className="border-[#68a46b]/30 bg-[#68a46b]/15 text-[#68a46b] text-xs font-semibold"
      >
        Concluída
      </Badge>
    );
  }
  if (running) {
    return (
      <Badge
        variant="outline"
        className="border-[#f05a50]/40 bg-[#f05a50]/15 text-[#f05a50] text-xs font-semibold"
      >
        Cronómetro ativo
      </Badge>
    );
  }
  if (status === "in_progress") {
    return (
      <Badge
        variant="outline"
        className="border-[#d3a548]/30 bg-[#d3a548]/15 text-[#f7d46d] text-xs font-semibold"
      >
        Em curso
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="border-white/10 bg-[#15191a] text-[#8a9092] text-xs font-semibold"
    >
      Por fazer
    </Badge>
  );
}

export function PanelInspector({
  panelCode,
  progress,
  serverNow,
  busy,
  error,
  onStartTimer,
  onStopTimer,
  onAddManual,
  onDeleteEntry,
  onToggleComplete,
}: PanelInspectorProps) {
  const [phaseKey, setPhaseKey] = useState<PanelPhaseKey>("application");
  const [hoursInput, setHoursInput] = useState<string>("0");
  const [minutesInput, setMinutesInput] = useState<string>("30");
  const [notesInput, setNotesInput] = useState<string>("");
  const [elapsedMs, setElapsedMs] = useState<number>(0);

  const runningId = progress?.runningEntryId ?? null;
  const runningStartedAt = progress?.runningStartedAt ?? null;
  const status = progress?.status ?? "pending";
  const isCompleted = status === "completed";
  const totalMinutes = progress?.totalMinutes ?? 0;
  const entries = progress?.entries ?? [];

  useEffect(() => {
    if (!runningStartedAt) return;
    const serverMs = new Date(serverNow).getTime();
    const offsetMs = Number.isFinite(serverMs) ? serverMs - Date.now() : 0;
    const startMs = new Date(runningStartedAt).getTime();

    const tick = () => {
      setElapsedMs(Math.max(0, Date.now() + offsetMs - startMs));
    };

    const immediate = setTimeout(tick, 0);
    const interval = setInterval(tick, 1000);
    return () => {
      clearTimeout(immediate);
      clearInterval(interval);
    };
  }, [runningStartedAt, serverNow]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const h = Math.max(0, Number(hoursInput) || 0);
    const m = Math.max(0, Number(minutesInput) || 0);
    const total = Math.round((h * 60 + m) * 100) / 100;
    if (total < 1) return;
    const ok = await onAddManual(panelCode, phaseKey, total, notesInput.trim() || undefined);
    if (ok) {
      setNotesInput("");
    }
  };

  const applyPreset = (mins: number) => {
    setHoursInput(String(Math.floor(mins / 60)));
    setMinutesInput(String(mins % 60));
  };

  const canComplete = totalMinutes > 0 || Boolean(runningId);

  return (
    <Card className="flex flex-col gap-5 border-white/[0.08] bg-[#101314] p-5">
      {/* Cabeçalho da peça */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] pb-4">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8a9092]">
            Peça selecionada
          </span>
          <h3 className="mt-0.5 text-lg font-bold text-[#f1ede5]">
            {panelLabel(panelCode)}
          </h3>
          <span className="font-mono text-[11px] text-[#8a9092]">{panelCode}</span>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <StatusBadge status={status} running={Boolean(runningId)} />
          <span className="font-mono text-sm font-bold text-[#f7d46d]">
            Total: {totalMinutes > 0 ? formatMinutes(totalMinutes) : "0 min"}
          </span>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-sm border border-[#f05a50]/30 bg-[#f05a50]/10 px-3 py-2 text-xs text-[#f05a50]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Fase */}
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="panel-phase-select"
          className="text-xs font-semibold text-[#a9adae]"
        >
          Fase do trabalho
        </label>
        <select
          id="panel-phase-select"
          value={phaseKey}
          disabled={busy || isCompleted}
          onChange={(e) => setPhaseKey(e.target.value as PanelPhaseKey)}
          className="h-9 rounded-sm border border-white/10 bg-[#15191a] px-3 text-xs text-[#f1ede5] outline-none focus:border-[#d3a548] disabled:opacity-50"
        >
          {SELECTABLE_PHASES.map((key) => (
            <option key={key} value={key}>
              {PHASE_NAMES[key] ?? key}
            </option>
          ))}
        </select>
      </div>

      {/* Cronómetro */}
      <div className="rounded-md border border-white/[0.06] bg-[#15191a] p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8a9092]">
              Cronómetro em tempo real
            </span>
            <span className="mt-0.5 font-mono text-2xl font-bold text-[#f1ede5]">
              {runningId ? formatElapsed(elapsedMs) : "00:00"}
            </span>
          </div>

          {runningId ? (
            <Button
              type="button"
              variant="danger"
              size="md"
              disabled={busy}
              onClick={() => onStopTimer(runningId)}
            >
              <Square className="h-4 w-4 fill-current" />
              <span>Parar</span>
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="md"
              disabled={busy || isCompleted}
              onClick={() => onStartTimer(panelCode, phaseKey)}
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Iniciar</span>
            </Button>
          )}
        </div>
        {runningId && (
          <p className="mt-2 text-[11px] text-[#8a9092]">
            Iniciado em {formatDateTime(runningStartedAt)}. Cronómetros com menos de 30s são descartados.
          </p>
        )}
      </div>

      {/* Lançamento manual (ideal para o que já foi feito) */}
      <form
        onSubmit={handleManualSubmit}
        className="flex flex-col gap-3 rounded-md border border-white/[0.06] bg-[#15191a]/60 p-4"
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#f1ede5]">
            Lançar tempo manualmente
          </span>
          <div className="flex items-center gap-1">
            {[15, 30, 60, 120].map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={busy || isCompleted}
                onClick={() => applyPreset(preset)}
                className="rounded-xs border border-white/10 bg-[#101314] px-2 py-0.5 font-mono text-[11px] text-[#a9adae] hover:border-[#d3a548]/50 hover:text-[#f7d46d] disabled:opacity-40 cursor-pointer"
              >
                {preset >= 60 ? `${preset / 60}h` : `${preset}m`}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <label htmlFor="manual-hours" className="text-[11px] text-[#8a9092]">
              Horas
            </label>
            <input
              id="manual-hours"
              type="number"
              min={0}
              max={24}
              step={1}
              value={hoursInput}
              disabled={busy || isCompleted}
              onChange={(e) => setHoursInput(e.target.value)}
              className="h-9 rounded-sm border border-white/10 bg-[#101314] px-3 font-mono text-xs text-[#f1ede5] outline-none focus:border-[#d3a548] disabled:opacity-50"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="manual-minutes" className="text-[11px] text-[#8a9092]">
              Minutos
            </label>
            <input
              id="manual-minutes"
              type="number"
              min={0}
              max={59}
              step={1}
              value={minutesInput}
              disabled={busy || isCompleted}
              onChange={(e) => setMinutesInput(e.target.value)}
              className="h-9 rounded-sm border border-white/10 bg-[#101314] px-3 font-mono text-xs text-[#f1ede5] outline-none focus:border-[#d3a548] disabled:opacity-50"
            />
          </div>
        </div>

        <input
          type="text"
          maxLength={200}
          placeholder="Notas opcionais (ex.: desmontagem incluída)"
          value={notesInput}
          disabled={busy || isCompleted}
          onChange={(e) => setNotesInput(e.target.value)}
          className="h-9 rounded-sm border border-white/10 bg-[#101314] px-3 text-xs text-[#f1ede5] placeholder:text-[#8a9092]/60 outline-none focus:border-[#d3a548] disabled:opacity-50"
        />

        <Button
          type="submit"
          variant="secondary"
          size="sm"
          disabled={
            busy ||
            isCompleted ||
            (Number(hoursInput) || 0) * 60 + (Number(minutesInput) || 0) < 1
          }
          className="w-full"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Adicionar tempo</span>
        </Button>
      </form>

      {/* Concluir / Reabrir peça */}
      <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
        {isCompleted ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => onToggleComplete(panelCode, false)}
            className="w-full"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reabrir peça</span>
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy || !canComplete}
            onClick={() => onToggleComplete(panelCode, true)}
            title={
              canComplete
                ? "Fecha o cronómetro (se ativo) e guarda a peça no Time Book"
                : "Regista tempo antes de marcar como concluída"
            }
            className="w-full border-[#68a46b]/40 text-[#68a46b] hover:border-[#68a46b] hover:bg-[#68a46b]/10"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Marcar peça concluída</span>
          </Button>
        )}
      </div>

      {/* Histórico de registos */}
      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold text-[#a9adae]">
          Registos desta peça ({entries.length})
        </span>
        {entries.length === 0 ? (
          <p className="rounded-sm border border-dashed border-white/[0.06] px-3 py-4 text-center text-xs text-[#8a9092]">
            Sem registos nesta peça. Inicia o cronómetro ou lança o tempo manualmente.
          </p>
        ) : (
          <ul className="flex max-h-60 flex-col gap-1.5 overflow-y-auto pr-1">
            {entries.map((entry) => (
              <li
                key={entry.id}
                className="flex items-center justify-between gap-2 rounded-sm border border-white/[0.05] bg-[#15191a]/70 px-3 py-2 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#f1ede5]">
                      {PHASE_NAMES[entry.phaseKey] ?? entry.phaseKey}
                    </span>
                    <span className="rounded-xs bg-white/[0.05] px-1.5 py-0.5 text-[10px] text-[#a9adae]">
                      {entry.source === "timer" ? "Cronómetro" : "Manual"}
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-[#8a9092]">
                    <span>{entry.technicianName}</span>
                    <span>•</span>
                    <span>{formatDateTime(entry.createdAt)}</span>
                    {entry.notes && (
                      <>
                        <span>•</span>
                        <span className="truncate text-[#a9adae]">{entry.notes}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className="font-mono font-bold text-[#f7d46d]">
                    {entry.minutes !== null ? (
                      formatMinutes(entry.minutes)
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#f05a50]">
                        <Clock className="h-3 w-3 animate-pulse" />
                        A correr
                      </span>
                    )}
                  </span>
                  {!isCompleted && entry.minutes !== null && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onDeleteEntry(entry.id)}
                      aria-label="Apagar registo"
                      title="Apagar registo"
                      className="rounded-xs p-1 text-[#8a9092] hover:bg-[#f05a50]/15 hover:text-[#f05a50] disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
