"use client";

import React, { useEffect, useState } from "react";
import {
  LogIn,
  LogOut,
  Clock,
  ChevronDown,
  ChevronUp,
  Trash2,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  clockInAction,
  clockOutAction,
  deleteClockEntryAction,
} from "@/app/actions/timebook";
import type { WorkshopClockSummary } from "@/domains/timebook/types";
import {
  formatDateTime,
  formatElapsed,
  formatMinutes,
} from "@/components/xflow/timebook/format";

export function TimeClockWidget({
  initialClock,
}: {
  initialClock: WorkshopClockSummary;
}) {
  const [clock, setClock] = useState<WorkshopClockSummary>(initialClock);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [elapsedMs, setElapsedMs] = useState<number>(0);

  const openEntry = clock.openEntry;

  useEffect(() => {
    if (!openEntry) return;
    const serverMs = new Date(clock.serverNow).getTime();
    const offsetMs = Number.isFinite(serverMs) ? serverMs - Date.now() : 0;
    const startMs = new Date(openEntry.clockInAt).getTime();

    const tick = () => {
      setElapsedMs(Math.max(0, Date.now() + offsetMs - startMs));
    };

    const immediate = setTimeout(tick, 0);
    const interval = setInterval(tick, 1000);
    return () => {
      clearTimeout(immediate);
      clearInterval(interval);
    };
  }, [openEntry, clock.serverNow]);

  const openMinutes = openEntry ? elapsedMs / 60_000 : 0;
  const totalTodayMinutes = clock.todayMinutes + openMinutes;
  const totalWeekMinutes = clock.weekMinutes + openMinutes;

  const handleClockIn = async () => {
    setBusy(true);
    setError(null);
    const res = await clockInAction();
    setBusy(false);
    if (!res.ok || !res.clock) {
      setError(res.error ?? "Erro ao picar entrada.");
      return;
    }
    setClock(res.clock);
  };

  const handleClockOut = async () => {
    setBusy(true);
    setError(null);
    const res = await clockOutAction();
    setBusy(false);
    if (!res.ok || !res.clock) {
      setError(res.error ?? "Erro ao picar saída.");
      return;
    }
    setClock(res.clock);
  };

  const handleDelete = async (entryId: string) => {
    setBusy(true);
    setError(null);
    const res = await deleteClockEntryAction(entryId);
    setBusy(false);
    if (!res.ok || !res.clock) {
      setError(res.error ?? "Erro ao apagar registo.");
      return;
    }
    setClock(res.clock);
  };

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-white/[0.08] bg-[#101314] p-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md border ${
              openEntry
                ? "border-[#68a46b]/40 bg-[#68a46b]/15 text-[#68a46b]"
                : "border-white/10 bg-[#15191a] text-[#8a9092]"
            }`}
          >
            <Clock className={`h-5 w-5 ${openEntry ? "animate-pulse" : ""}`} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[#f1ede5]">
                Ponto na Oficina
              </span>
              {openEntry ? (
                <span className="rounded-xs bg-[#68a46b]/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#68a46b]">
                  Em serviço · {formatElapsed(elapsedMs)}
                </span>
              ) : (
                <span className="rounded-xs bg-white/[0.05] px-2 py-0.5 text-[11px] text-[#8a9092]">
                  Fora da oficina
                </span>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[11px] text-[#a9adae]">
              <span>
                Hoje:{" "}
                <strong className="font-mono text-[#f7d46d]">
                  {formatMinutes(totalTodayMinutes)}
                </strong>
              </span>
              <span>•</span>
              <span>
                Esta semana:{" "}
                <strong className="font-mono text-[#f1ede5]">
                  {formatMinutes(totalWeekMinutes)}
                </strong>
              </span>
              {openEntry && (
                <>
                  <span>•</span>
                  <span className="text-[#8a9092]">
                    Entrada: {formatDateTime(openEntry.clockInAt)}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {openEntry ? (
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={busy}
              onClick={handleClockOut}
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Picar Saída</span>
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={busy}
              onClick={handleClockIn}
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Picar Entrada</span>
            </Button>
          )}

          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="inline-flex h-8 items-center gap-1 rounded-sm border border-white/10 bg-[#15191a] px-2.5 text-xs text-[#a9adae] hover:border-white/20 hover:text-[#f1ede5] cursor-pointer"
          >
            <span>Registos ({clock.recentEntries.length})</span>
            {showHistory ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-sm border border-[#f05a50]/30 bg-[#f05a50]/10 px-3 py-2 text-xs text-[#f05a50]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {showHistory && (
        <div className="border-t border-white/[0.06] pt-3">
          {clock.recentEntries.length === 0 ? (
            <p className="text-center text-xs text-[#8a9092] py-2">
              Ainda não há registos de ponto. Clica em &ldquo;Picar Entrada&rdquo; ao chegar à oficina.
            </p>
          ) : (
            <ul className="flex max-h-48 flex-col gap-1.5 overflow-y-auto pr-1">
              {clock.recentEntries.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-center justify-between gap-2 rounded-sm border border-white/[0.05] bg-[#15191a]/70 px-3 py-2 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-x-2 text-[#a9adae]">
                    <span className="font-semibold text-[#f1ede5]">
                      {formatDateTime(entry.clockInAt)}
                    </span>
                    <span>→</span>
                    <span>
                      {entry.clockOutAt ? formatDateTime(entry.clockOutAt) : "Em curso"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#f7d46d]">
                      {entry.minutes !== null ? formatMinutes(entry.minutes) : "Ativo"}
                    </span>
                    {entry.clockOutAt !== null && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDelete(entry.id)}
                        aria-label="Apagar registo de ponto"
                        className="rounded-xs p-1 text-[#8a9092] hover:bg-[#f05a50]/15 hover:text-[#f05a50] cursor-pointer"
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
      )}
    </div>
  );
}
