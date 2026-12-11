"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Car, CheckCircle2, Clock, ExternalLink, Layers, Timer } from "lucide-react";
import {
  getPanelBoardAction,
  startPanelTimerAction,
  stopPanelTimerAction,
  addManualPanelTimeAction,
  deletePanelTimeEntryAction,
  setPanelCompletedAction,
} from "@/app/actions/timebook";
import { getPanelLayout } from "@/domains/timebook/panels";
import { BODY_TYPE_LABELS, type BodyType } from "@/domains/vehicles/types";
import type {
  PanelPhaseKey,
  TrackableWorkOrder,
  WorkOrderPanelBoard,
} from "@/domains/timebook/types";
import { VehiclePanelDiagram } from "@/components/xflow/timebook/VehiclePanelDiagram";
import { PanelInspector } from "@/components/xflow/timebook/PanelInspector";
import { formatDate, formatMinutes } from "@/components/xflow/timebook/format";

interface WorkOrderPanelTrackerProps {
  workOrders: TrackableWorkOrder[];
  initialBoard: WorkOrderPanelBoard | null;
}

function defaultPanelForBoard(board: WorkOrderPanelBoard | null): string {
  if (!board) return "";
  const running = board.panels.find((p) => p.runningEntryId);
  if (running) return running.panelCode;
  const inProgress = board.panels.find((p) => p.status === "in_progress");
  if (inProgress) return inProgress.panelCode;
  const layout = getPanelLayout(board.workOrder.bodyType);
  return layout.panels[0]?.code ?? "";
}

export function WorkOrderPanelTracker({
  workOrders,
  initialBoard,
}: WorkOrderPanelTrackerProps) {
  const [jobs, setJobs] = useState<TrackableWorkOrder[]>(workOrders);
  const [board, setBoard] = useState<WorkOrderPanelBoard | null>(initialBoard);
  const [selectedPanelCode, setSelectedPanelCode] = useState<string>(() =>
    defaultPanelForBoard(initialBoard)
  );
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
  const completedCount = layout.panels.filter(
    (p) => progressByCode.get(p.code)?.status === "completed"
  ).length;
  const totalLoggedMinutes = board.panels.reduce((sum, p) => sum + p.totalMinutes, 0);
  const runningCount = board.panels.filter((p) => p.runningEntryId !== null).length;

  const bodyLabel =
    BODY_TYPE_LABELS[activeWorkOrder.bodyType as BodyType] ?? activeWorkOrder.bodyType;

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
    setSelectedPanelCode(defaultPanelForBoard(res.board));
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
    applyActionResult(res);
  };

  const handleStopTimer = async (entryId: string) => {
    setBusy(true);
    const res = await stopPanelTimerAction(activeWorkOrder.id, entryId);
    setBusy(false);
    applyActionResult(res);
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
    applyActionResult(res);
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
              {completedCount}/{layout.panels.length}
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
