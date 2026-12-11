"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Square, Timer, ExternalLink } from "lucide-react";
import { getActiveTimerAction, stopPanelTimerAction } from "@/app/actions/timebook";
import { PHASE_NAMES } from "@/domains/timebook/benchmarks";
import type { RunningPanelTimerInfo } from "@/domains/timebook/types";
import { formatElapsed } from "@/components/xflow/timebook/format";

export const TIMER_CHANGED_EVENT = "xflow-timer-changed";

export function notifyTimerChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(TIMER_CHANGED_EVENT));
  }
}

export function ActiveTimerBanner({
  initialTimer,
}: {
  initialTimer: RunningPanelTimerInfo | null;
}) {
  const router = useRouter();
  const [timer, setTimer] = useState<RunningPanelTimerInfo | null>(initialTimer);
  const [prevInitial, setPrevInitial] = useState<RunningPanelTimerInfo | null>(initialTimer);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [stopping, setStopping] = useState(false);

  if (prevInitial !== initialTimer) {
    setPrevInitial(initialTimer);
    setTimer(initialTimer);
  }

  useEffect(() => {
    const refreshFromServer = async () => {
      const res = await getActiveTimerAction();
      if (res.ok) {
        setTimer(res.timer ?? null);
      }
    };
    window.addEventListener(TIMER_CHANGED_EVENT, refreshFromServer);
    return () => window.removeEventListener(TIMER_CHANGED_EVENT, refreshFromServer);
  }, []);

  useEffect(() => {
    if (!timer) return;
    const serverMs = new Date(timer.serverNow).getTime();
    const offsetMs = Number.isFinite(serverMs) ? serverMs - Date.now() : 0;
    const startMs = new Date(timer.startedAt).getTime();

    const tick = () => {
      setElapsedMs(Math.max(0, Date.now() + offsetMs - startMs));
    };

    const immediate = setTimeout(tick, 0);
    const interval = setInterval(tick, 1000);
    return () => {
      clearTimeout(immediate);
      clearInterval(interval);
    };
  }, [timer]);

  if (!timer) return null;

  const handleStop = async () => {
    if (stopping) return;
    setStopping(true);
    const res = await stopPanelTimerAction(timer.workOrderId, timer.entryId);
    setStopping(false);
    if (res.ok) {
      setTimer(null);
      notifyTimerChanged();
      router.refresh();
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="px-4 pt-3 sm:px-6 lg:px-8 max-w-[1680px] w-full mx-auto"
    >
      <div className="flex flex-col gap-2 rounded-md border border-[#d3a548]/45 bg-gradient-to-r from-[#241b0b] via-[#17130b] to-[#101314] px-3.5 py-2.5 shadow-md sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm bg-[#f05a50]/20 text-[#f05a50]">
            <Timer className="h-4 w-4 animate-pulse" />
          </span>
          <div className="min-w-0 text-xs">
            <div className="flex flex-wrap items-center gap-x-2">
              <span className="font-bold uppercase tracking-wider text-[#f7d46d] text-[11px]">
                Cronómetro ativo
              </span>
              <span className="font-semibold text-[#f1ede5] truncate">
                {timer.vehicleLabel} — {timer.panelLabel}
              </span>
              <span className="text-[#a9adae]">
                ({PHASE_NAMES[timer.phaseKey] ?? timer.phaseKey})
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 sm:justify-end">
          <span className="font-mono text-sm font-bold text-[#f7d46d]">
            {formatElapsed(elapsedMs)}
          </span>

          <div className="flex items-center gap-2">
            <Link
              href={`/time-book?tab=tracker&workOrderId=${encodeURIComponent(timer.workOrderId)}&panel=${encodeURIComponent(timer.panelCode)}`}
              className="inline-flex h-7 items-center gap-1 rounded-sm border border-white/15 bg-white/[0.05] px-2.5 text-[11px] font-medium text-[#f1ede5] hover:border-[#d3a548]/60 hover:text-[#f7d46d]"
            >
              <span>Abrir</span>
              <ExternalLink className="h-3 w-3" />
            </Link>

            <button
              type="button"
              disabled={stopping}
              onClick={handleStop}
              className="inline-flex h-7 items-center gap-1.5 rounded-sm border border-[#f05a50]/40 bg-[#f05a50]/20 px-2.5 text-[11px] font-semibold text-[#f05a50] hover:bg-[#f05a50]/30 disabled:opacity-50 cursor-pointer"
            >
              <Square className="h-3 w-3 fill-current" />
              <span>{stopping ? "A parar..." : "Parar"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
