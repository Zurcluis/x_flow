"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CalendarClock, Car, CheckCircle2, Clock, ExternalLink, Layers, Timer } from "lucide-react";
import {
  getPanelBoardAction,
  startPanelTimerAction,
  stopPanelTimerAction,
  addManualPanelTimeAction,
  deletePanelTimeEntryAction,
  setPanelCompletedAction,
} from "@/app/actions/timebook";
import {
  estimateRemainingHoursForVehicle,
  estimateVehicleCompletion,
} from "@/domains/timebook/forecast";
import { getPanelLayout } from "@/domains/timebook/panels";
import { BODY_TYPE_LABELS, type BodyType } from "@/domains/vehicles/types";
import type {
  PanelPhaseKey,
  TrackableWorkOrder,
  VehicleTimeBookModel,
  WorkOrderPanelBoard,
} from "@/domains/timebook/types";
import { VehiclePanelDiagram } from "@/components/xflow/timebook/VehiclePanelDiagram";
import { PanelInspector } from "@/components/xflow/timebook/PanelInspector";
import { notifyTimerChanged } from "@/components/xflow/timebook/ActiveTimerBanner";
import { formatDate, formatMinutes, replaceUrlParams } from "@/components/xflow/timebook/format";

interface WorkOrderPanelTrackerProps {
  workOrders: TrackableWorkOrder[];
  initialBoard: WorkOrderPanelBoard | null;
  benchmarkModels?: VehicleTimeBookModel[];
  initialPanelCode?: string;
}

function defaultPanelForBoard(
  board: WorkOrderPanelBoard | null,
  preferredPanelCode?: string
): string {
  if (!board) return "";
  const layout = getPanelLayout(board.workOrder.bodyType);
  if (preferredPanelCode && layout.panels.some((p) => p.code === preferredPanelCode)) {
    return preferredPanelCode;
  }
  const running = board.panels.find((p) => p.runningEntryId);
  if (running) return running.panelCode;
  const inProgress = board.panels.find((p) => p.status === "in_progress");
  if (inProgress) return inProgress.panelCode;
  return layout.panels[0]?.code ?? "";
}

export function WorkOrderPanelTracker({
  workOrders,
  initialBoard,
  benchmarkModels = [],
  initialPanelCode,
}: WorkOrderPanelTrackerProps) {
  const [jobs, setJobs] = useState<TrackableWorkOrder[]>(workOrders);
  const [prevWorkOrders, setPrevWorkOrders] = useState<TrackableWorkOrder[]>(workOrders);
  if (prevWorkOrders !== workOrders) {
    setPrevWorkOrders(workOrders);
    setJobs(workOrders);
  }
  const [board, setBoard] = useState<WorkOrderPanelBoard | null>(initialBoard);
  const [prevInitialBoard, setPrevInitialBoard] = useState<WorkOrderPanelBoard | null>(initialBoard);
  if (prevInitialBoard !== initialBoard) {
    setPrevInitialBoard(initialBoard);
    if (
      initialBoard &&
      (!board || initialBoard.workOrder.vehicleId === board.workOrder.vehicleId)
    ) {
      setBoard(initialBoard);
    }
  }
  const [selectedPanelCode, setSelectedPanelCode] = useState<string>(() =>
    defaultPanelForBoard(initialBoard, initialPanelCode)
  );
  const [manualRemainingInput, setManualRemainingInput] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (jobs.length === 0 || !board) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-white/[0.08] bg-[#101314]/60 px-6 py-14 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#d3a548]/10 text-[#d3a548]">
          <Car className="h-6 w-6" />
        </div>
        <h2 className="text-base font-bold text-[#f1ede5]">
          Sem viaturas na Agenda ou em produção
        </h2>
        <p className="max-w-md text-xs leading-relaxed text-[#8a9092]">
          As viaturas marcadas na Agenda (ou em Produção) aparecem aqui automaticamente para
          clicares peça a peça e contabilizar o tempo real.
        </p>
        <Link
          href="/calendar"
          className="mt-2 inline-flex h-8 items-center justify-center gap-2 rounded-sm border border-[#d3a548]/40 px-3 text-xs font-medium text-[#f1ede5] transition-all hover:border-[#d3a548] hover:bg-[#d3a548]/10"
        >
          <Layers className="h-4 w-4" />
          <span>Ir para Agenda</span>
        </Link>
      </div>
    );
  }

  const activeWorkOrder = board.workOrder;
  const layout = getPanelLayout(activeWorkOrder.bodyType);
  const activePanelCode =
    layout.panels.some((p) => p.code === selectedPanelCode)
      ? selectedPanelCode
      : layout.panels[0]?.code ?? "";

  const progressByCode = new Map(board.panels.map((p) => [p.panelCode, p]));
  const corePanels = layout.panels.filter((p) => !p.optional);
  const completedCount = corePanels.filter(
    (p) => progressByCode.get(p.code)?.status === "completed"
  ).length;
  const totalLoggedMinutes = board.panels.reduce((sum, p) => sum + p.totalMinutes, 0);
  const runningCount = board.panels.filter((p) => p.runningEntryId !== null).length;

  const bodyLabel =
    BODY_TYPE_LABELS[activeWorkOrder.bodyType as BodyType] ?? activeWorkOrder.bodyType;

  const matchedBenchmark = benchmarkModels.find(
    (m) =>
      m.make.toLowerCase() === activeWorkOrder.make.toLowerCase() &&
      m.model.toLowerCase() === activeWorkOrder.model.toLowerCase() &&
      m.bodyType.toLowerCase() === activeWorkOrder.bodyType.toLowerCase()
  );

  const autoRemaining = estimateRemainingHoursForVehicle({
    panelCodes: layout.panels.map((p) => p.code),
    progress: board.panels,
    benchmarkParts: matchedBenchmark?.parts ?? [],
    estimatedHours: activeWorkOrder.estimatedHours,
  });

  const effectiveRemainingHours =
    manualRemainingInput !== null
      ? Math.max(0, Number(manualRemainingInput) || 0)
      : autoRemaining.remainingHours;

  const completionForecast = estimateVehicleCompletion(
    effectiveRemainingHours,
    new Date(board.serverNow)
  );

  const completionLabel = completionForecast.isToday
    ? `Hoje às ${completionForecast.completionTime}`
    : completionForecast.isTomorrow
      ? `Amanhã às ${completionForecast.completionTime}`
      : `${formatDate(completionForecast.completionIso)} às ${completionForecast.completionTime}`;

  const handleSelectWorkOrder = async (workOrderId: string) => {
    if (workOrderId === activeWorkOrder.id) return;
    setBusy(true);
    setError(null);
    const res = await getPanelBoardAction(workOrderId);
    setBusy(false);
    if (!res.ok || !res.board) {
      setError(res.error ?? "Não foi possível carregar a obra.");
      return;
    }
    setBoard(res.board);
    const nextPanel = defaultPanelForBoard(res.board);
    setSelectedPanelCode(nextPanel);
    setManualRemainingInput(null);
    replaceUrlParams({ workOrderId: res.board.workOrder.id, panel: nextPanel || null });
  };

  const applyActionResult = (res: {
    ok: boolean;
    error?: string;
    board?: WorkOrderPanelBoard | null;
  }): boolean => {
    if (!res.ok) {
      setError(res.error ?? "Ocorreu um erro ao guardar.");
      return false;
    }
    if (res.board) {
      const updated = res.board;
      setBoard(updated);
      replaceUrlParams({ workOrderId: updated.workOrder.id });
      setJobs((prev) =>
        prev.map((job) =>
          job.vehicleId === updated.workOrder.vehicleId
            ? {
                ...job,
                id: updated.workOrder.id,
                workOrderId: updated.workOrder.workOrderId,
                workOrderNumber: updated.workOrder.workOrderNumber,
                status: updated.workOrder.status,
              }
            : job
        )
      );
    }
    setError(null);
    return true;
  };

  const handleStartTimer = async (panelCode: string, phaseKey: PanelPhaseKey) => {
    setBusy(true);
    const res = await startPanelTimerAction(activeWorkOrder.id, panelCode, phaseKey);
    setBusy(false);
    if (applyActionResult(res)) notifyTimerChanged();
  };

  const handleStopTimer = async (entryId: string) => {
    setBusy(true);
    const res = await stopPanelTimerAction(activeWorkOrder.id, entryId);
    setBusy(false);
    if (applyActionResult(res)) notifyTimerChanged();
  };

  const handleAddManual = async (
    panelCode: string,
    phaseKey: PanelPhaseKey,
    minutes: number,
    notes?: string
  ): Promise<boolean> => {
    setBusy(true);
    const res = await addManualPanelTimeAction(
      activeWorkOrder.id,
      panelCode,
      phaseKey,
      minutes,
      notes
    );
    setBusy(false);
    return applyActionResult(res);
  };

  const handleDeleteEntry = async (entryId: string) => {
    setBusy(true);
    const res = await deletePanelTimeEntryAction(activeWorkOrder.id, entryId);
    setBusy(false);
    applyActionResult(res);
  };

  const handleToggleComplete = async (panelCode: string, completed: boolean) => {
    setBusy(true);
    const res = await setPanelCompletedAction(activeWorkOrder.id, panelCode, completed);
    setBusy(false);
    if (applyActionResult(res)) notifyTimerChanged();
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Seletor de obra em curso */}
      <div className="flex flex-col gap-3 rounded-lg border border-white/[0.08] bg-[#101314] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1 sm:min-w-[320px]">
          <label
            htmlFor="trackable-wo-select"
            className="text-[11px] font-semibold uppercase tracking-wider text-[#8a9092]"
          >
            Viatura na Agenda / em curso
          </label>
          <select
            id="trackable-wo-select"
            value={activeWorkOrder.id}
            disabled={busy}
            onChange={(e) => handleSelectWorkOrder(e.target.value)}
            className="h-9 rounded-sm border border-white/10 bg-[#15191a] px-3 text-xs font-semibold text-[#f1ede5] outline-none focus:border-[#d3a548]"
          >
            {jobs.map((wo) => {
              const tag =
                wo.source === "agenda" && wo.startTime
                  ? `Agenda ${formatDate(wo.startTime)}`
                  : wo.workOrderNumber;
              return (
                <option key={wo.id} value={wo.id}>
                  {wo.make} {wo.model} ({wo.plateDisplay || "Sem matrícula"}) — {wo.serviceTitle} [{tag}]
                </option>
              );
            })}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5 rounded-sm border border-white/[0.06] bg-[#15191a] px-3 py-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#68a46b]" />
            <span className="font-mono font-bold text-[#f1ede5]">
              {completedCount}/{corePanels.length}
            </span>
            <span className="text-[#8a9092]">peças</span>
          </div>

          <div className="flex items-center gap-1.5 rounded-sm border border-white/[0.06] bg-[#15191a] px-3 py-1.5">
            <Clock className="h-3.5 w-3.5 text-[#f7d46d]" />
            <span className="font-mono font-bold text-[#f7d46d]">
              {formatMinutes(totalLoggedMinutes)}
            </span>
            <span className="text-[#8a9092]">registados</span>
          </div>

          {runningCount > 0 && (
            <div className="flex items-center gap-1.5 rounded-sm border border-[#f05a50]/30 bg-[#f05a50]/10 px-3 py-1.5 text-[#f05a50]">
              <Timer className="h-3.5 w-3.5 animate-pulse" />
              <span className="font-mono font-bold">{runningCount}</span>
              <span>ativo{runningCount > 1 ? "s" : ""}</span>
            </div>
          )}

          {activeWorkOrder.workOrderId ? (
            <Link
              href={`/production/${activeWorkOrder.workOrderId}`}
              className="inline-flex items-center gap-1 text-[#a9adae] hover:text-[#f7d46d]"
            >
              <span>Abrir obra</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <Link
              href="/calendar"
              className="inline-flex items-center gap-1 text-[#a9adae] hover:text-[#f7d46d]"
            >
              <span>Ver Agenda</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* Cabeçalho da viatura */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#a9adae]">
        <span>
          <strong className="text-[#f1ede5]">
            {activeWorkOrder.make} {activeWorkOrder.model}
          </strong>{" "}
          • Estilo: <strong className="text-[#f7d46d]">{bodyLabel}</strong> • Ano:{" "}
          {activeWorkOrder.generationYear || "—"} • Serviço: {activeWorkOrder.serviceTitle}
        </span>
        <Link
          href={`/vehicles/${activeWorkOrder.vehicleId}`}
          className="text-[11px] text-[#8a9092] underline-offset-2 hover:text-[#f7d46d] hover:underline"
        >
          Ver / editar estilo da viatura
        </Link>
      </div>

      {/* Previsão de conclusão da viatura */}
      <div className="flex flex-col justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#15191a]/70 p-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#d3a548]/15 text-[#f7d46d]">
            <CalendarClock className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[#f1ede5]">
                Previsão de conclusão:
              </span>
              <span className="font-mono text-sm font-bold text-[#f7d46d]">
                {effectiveRemainingHours > 0 ? completionLabel : "Concluído / Sem horas pendentes"}
              </span>
            </div>
            <span className="mt-0.5 block text-[11px] text-[#8a9092]">
              {manualRemainingInput !== null
                ? "Estimativa manual em curso"
                : autoRemaining.source === "timebook_panels"
                  ? `Baseado nas medianas do Time Book (${autoRemaining.matchedPanelsCount} peças por fazer)`
                  : autoRemaining.source === "work_order_estimate"
                    ? `Baseado na estimativa da obra (${activeWorkOrder.estimatedHours}h planeadas)`
                    : "Indica as horas restantes para calcular quando termina"}
              {effectiveRemainingHours > 0 &&
                ` • ${completionForecast.workdaysNeeded} dia(s) útil(eis)`}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="remaining-hours-input" className="text-[11px] text-[#8a9092]">
            Horas restantes:
          </label>
          <input
            id="remaining-hours-input"
            type="number"
            min={0}
            max={200}
            step={0.5}
            value={
              manualRemainingInput !== null
                ? manualRemainingInput
                : String(autoRemaining.remainingHours)
            }
            onChange={(e) => setManualRemainingInput(e.target.value)}
            className="h-8 w-20 rounded-sm border border-white/10 bg-[#101314] px-2.5 font-mono text-xs text-[#f1ede5] outline-none focus:border-[#d3a548]"
          />
          {manualRemainingInput !== null && (
            <button
              type="button"
              onClick={() => setManualRemainingInput(null)}
              className="text-[11px] text-[#a9adae] underline-offset-2 hover:text-[#f7d46d] hover:underline cursor-pointer"
            >
              Repor
            </button>
          )}
        </div>
      </div>

      {/* Diagrama + Inspetor da peça */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-7">
          <VehiclePanelDiagram
            bodyType={activeWorkOrder.bodyType}
            panels={board.panels}
            selectedPanelCode={activePanelCode}
            onSelectPanel={(code) => {
              setSelectedPanelCode(code);
              setError(null);
              replaceUrlParams({ panel: code });
            }}
          />
        </div>
        <div className="lg:col-span-5 lg:sticky lg:top-6">
          {activePanelCode && (
            <PanelInspector
              panelCode={activePanelCode}
              progress={progressByCode.get(activePanelCode)}
              serverNow={board.serverNow}
              busy={busy}
              error={error}
              onStartTimer={handleStartTimer}
              onStopTimer={handleStopTimer}
              onAddManual={handleAddManual}
              onDeleteEntry={handleDeleteEntry}
              onToggleComplete={handleToggleComplete}
            />
          )}
        </div>
      </div>
    </div>
  );
}
