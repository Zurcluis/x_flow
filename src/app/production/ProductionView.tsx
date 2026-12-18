"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useUrlState } from "@/lib/url-state";
import {
  Layers,
  Wrench,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Search,
  Plus,
  Kanban,
  List,
  Calendar,
  ChevronDown,
  ChevronUp,
  TrendingUp,
  Pencil,
  Trash2,
} from "lucide-react";
import {
  deleteWorkOrderAction,
  updateWorkOrderAction,
  updateWorkOrderStatusAction,
} from "@/app/actions/production";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  DeleteWorkOrderModal,
  EditWorkOrderModal,
} from "@/components/xflow/production/EditWorkOrderModal";
import { WorkOrder } from "@/domains/checkins/types";
import { getMaterialCategoryLabel } from "@/domains/production/dossier";
import type { TechnicianOption } from "@/server/calendar";
import type { ProductionCalendarItem, UpdateWorkOrderInput } from "@/server/production";
import { formatCurrency } from "@/lib/formatting";

const KANBAN_COLUMNS: Array<{
  status: WorkOrder["status"];
  label: string;
  accent: string;
}> = [
  { status: "draft", label: "Rascunho", accent: "text-[#8a9092]" },
  { status: "in_progress", label: "Em Curso", accent: "text-[#d3a548]" },
  { status: "waiting_parts", label: "Aguardar Peças", accent: "text-[#f05a50]" },
  { status: "quality_control", label: "Controlo de Qualidade", accent: "text-[#6e93b5]" },
  { status: "completed", label: "Concluído", accent: "text-[#68a46b]" },
];

const STATUS_BADGE: Record<
  WorkOrder["status"],
  { label: string; variant: "in_progress" | "waiting_parts" | "success" | "danger" | "outline" }
> = {
  draft: { label: "Rascunho", variant: "outline" },
  in_progress: { label: "Em Produção", variant: "in_progress" },
  waiting_parts: { label: "A Guardar Peças", variant: "danger" },
  quality_control: { label: "Em Controlo de Qualidade", variant: "in_progress" },
  completed: { label: "Concluída", variant: "success" },
};

function statusLabel(status: WorkOrder["status"]): string {
  return KANBAN_COLUMNS.find((column) => column.status === status)?.label ?? status;
}

interface ProductionViewProps {
  initialWorkOrders: WorkOrder[];
  calendarAppointments?: ProductionCalendarItem[];
  technicians?: TechnicianOption[];
  showFinancials?: boolean;
  canManage?: boolean;
}

export function ProductionView({
  initialWorkOrders,
  calendarAppointments = [],
  technicians = [],
  showFinancials = false,
  canManage = false,
}: ProductionViewProps) {
  const router = useRouter();
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>(initialWorkOrders);
  const [activeTab, setActiveTab] = useUrlState<"all" | "in_progress" | "waiting_parts">(
    "tab",
    "all",
    ["all", "in_progress", "waiting_parts"]
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useUrlState<"kanban" | "list">(
    "view",
    "kanban",
    ["kanban", "list"]
  );
  const [showCalendarStrip, setShowCalendarStrip] = useState(true);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropColumn, setDropColumn] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [editingOrder, setEditingOrder] = useState<WorkOrder | null>(null);
  const [deletingOrder, setDeletingOrder] = useState<WorkOrder | null>(null);
  const [modalPending, setModalPending] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; message: string } | null>(
    null
  );
  const [lastSynced, setLastSynced] = useState(initialWorkOrders);
  if (lastSynced !== initialWorkOrders) {
    setLastSynced(initialWorkOrders);
    setWorkOrders(initialWorkOrders);
  }

  const handleMoveCard = async (workOrderId: string, status: WorkOrder["status"]) => {
    if (pendingId) return;
    const wo = workOrders.find((w) => w.id === workOrderId);
    if (!wo || wo.status === status) return;

    const previousStatus = wo.status;
    setPendingId(workOrderId);
    setFeedback(null);
    setWorkOrders((prev) =>
      prev.map((w) => (w.id === workOrderId ? { ...w, status } : w))
    );

    try {
      const result = await updateWorkOrderStatusAction(workOrderId, status);
      if (!result.ok) {
        setWorkOrders((prev) =>
          prev.map((w) => (w.id === workOrderId ? { ...w, status: previousStatus } : w))
        );
        setFeedback({
          tone: "error",
          message: result.error || "Não foi possível alterar o estado da ordem.",
        });
        return;
      }
      setFeedback({
        tone: "success",
        message: `${wo.workOrderNumber} movida para ${statusLabel(status)}.`,
      });
      router.refresh();
    } catch (error) {
      setWorkOrders((prev) =>
        prev.map((w) => (w.id === workOrderId ? { ...w, status: previousStatus } : w))
      );
      setFeedback({
        tone: "error",
        message:
          error instanceof Error
            ? error.message
            : "Não foi possível alterar o estado da ordem.",
      });
    } finally {
      setPendingId(null);
    }
  };

  const handleSaveOrderEdit = async (input: UpdateWorkOrderInput) => {
    if (!editingOrder || modalPending) return;
    setModalPending(true);
    setFeedback(null);
    try {
      const result = await updateWorkOrderAction(editingOrder.id, input);
      if (!result.ok) {
        setFeedback({
          tone: "error",
          message: result.error || "Não foi possível atualizar a obra.",
        });
        return;
      }
      setFeedback({
        tone: "success",
        message: `Ficha de ${editingOrder.workOrderNumber} atualizada.`,
      });
      setEditingOrder(null);
      router.refresh();
    } finally {
      setModalPending(false);
    }
  };

  const handleConfirmDeleteOrder = async () => {
    if (!deletingOrder || modalPending) return;
    setModalPending(true);
    setFeedback(null);
    try {
      const result = await deleteWorkOrderAction(deletingOrder.id);
      if (!result.ok) {
        setFeedback({
          tone: "error",
          message: result.error || "Não foi possível eliminar a obra.",
        });
        setDeletingOrder(null);
        return;
      }
      setWorkOrders((prev) => prev.filter((w) => w.id !== deletingOrder.id));
      setFeedback({
        tone: "success",
        message: `Ordem ${deletingOrder.workOrderNumber} eliminada.`,
      });
      setDeletingOrder(null);
      router.refresh();
    } finally {
      setModalPending(false);
    }
  };

  const totalActiveJobs = workOrders.filter((wo) => wo.status === "in_progress").length;
  const draftOrders = workOrders.filter((wo) => wo.status === "draft");
  const qcOrders = workOrders.filter((wo) => wo.status === "quality_control");
  const completedOrders = workOrders.filter((wo) => wo.status === "completed");
  const waitingOrders = workOrders.filter((wo) => wo.status === "waiting_parts");
  const averageProgress = Math.round(
    workOrders.reduce((acc, wo) => acc + wo.progressPercentage, 0) / (workOrders.length || 1)
  );
  const totalHours = workOrders.reduce((acc, wo) => acc + wo.actualHoursSpent, 0);
  const activeWorkOrders = workOrders.filter((wo) => wo.status !== "completed");
  const forecastTotalWithVat = activeWorkOrders.reduce(
    (acc, wo) => acc + (wo.estimatedTotalWithVat ?? 0),
    0
  );
  const forecastMargin = activeWorkOrders.reduce(
    (acc, wo) => acc + (wo.estimatedMarginAmount ?? 0),
    0
  );
  const forecastPendingToReceive = activeWorkOrders.reduce(
    (acc, wo) =>
      acc + Math.max(0, (wo.estimatedTotalWithVat ?? 0) - (wo.depositPaidAmount ?? 0)),
    0
  );

  const searchedOrders = workOrders.filter((wo) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      wo.workOrderNumber.toLowerCase().includes(q) ||
      wo.vehiclePlate.toLowerCase().includes(q) ||
      wo.vehicleModel.toLowerCase().includes(q) ||
      wo.customerName.toLowerCase().includes(q) ||
      wo.primaryTechnicianName.toLowerCase().includes(q) ||
      wo.serviceTitle.toLowerCase().includes(q)
    );
  });

  const filteredOrders = searchedOrders.filter((wo) => {
    if (activeTab === "in_progress" && wo.status !== "in_progress") return false;
    if (activeTab === "waiting_parts" && wo.status !== "waiting_parts") return false;
    return true;
  });

  const calendarByVehicleId = new Map<string, ProductionCalendarItem>();
  for (const appt of calendarAppointments) {
    if (appt.vehicleId && !calendarByVehicleId.has(appt.vehicleId)) {
      calendarByVehicleId.set(appt.vehicleId, appt);
    }
  }

  return (
    <div className="flex flex-col gap-6 pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.04]">
        <div className="flex flex-col">
          <span className="text-xs font-medium text-[#a9adae]">
            Controlo Operacional de Fábrica & Execução
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-[#f1ede5]">
            Produção & Ordens de Trabalho
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <div
            className="flex items-center gap-1 p-1 rounded-md bg-[#101314] border border-white/[0.06]"
            role="group"
            aria-label="Modo de visualização"
          >
            <button
              onClick={() => setViewMode("kanban")}
              aria-pressed={viewMode === "kanban"}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-medium transition-all cursor-pointer ${
                viewMode === "kanban"
                  ? "bg-[#1f1b14] text-[#f7d46d] border border-[#d3a548]/40"
                  : "text-[#a9adae] hover:text-[#f1ede5]"
              }`}
            >
              <Kanban className="h-3.5 w-3.5" />
              <span>Kanban</span>
            </button>
            <button
              onClick={() => setViewMode("list")}
              aria-pressed={viewMode === "list"}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-medium transition-all cursor-pointer ${
                viewMode === "list"
                  ? "bg-[#1f1b14] text-[#f7d46d] border border-[#d3a548]/40"
                  : "text-[#a9adae] hover:text-[#f1ede5]"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Lista</span>
            </button>
          </div>
          <Link
            href="/calendar"
            className={buttonStyles({
              variant: "outline",
              size: "sm",
              className: "bg-[#101314] border-white/[0.08] hover:border-[#d3a548] text-[#f1ede5]",
            })}
          >
            <Calendar className="h-4 w-4 text-[#d3a548]" />
            <span>Agenda</span>
          </Link>
          <Link href="/checkins/new">
            <Button variant="primary">
              <Plus className="h-4 w-4" />
              <span>Novo Check-in / Ordem</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Top Cards */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 gap-4 ${
          showFinancials ? "lg:grid-cols-5" : "lg:grid-cols-4"
        }`}
      >
        <div className="flex flex-col gap-1.5 p-4 rounded-lg bg-[#101314] border border-white/[0.08]">
          <div className="flex items-center justify-between text-xs text-[#a9adae]">
            <span>Trabalhos em Curso</span>
            <Layers className="h-4 w-4 text-[#d3a548]" />
          </div>
          <span className="text-2xl font-black text-[#f1ede5] tabular-nums">
            {totalActiveJobs} Viatura{totalActiveJobs === 1 ? "" : "s"}
          </span>
          <span className="text-[12px] text-[#8a9092]">
            {draftOrders.length} em rascunho · {qcOrders.length} em QC
          </span>
        </div>

        <div className="flex flex-col gap-1.5 p-4 rounded-lg bg-[#101314] border border-white/[0.08]">
          <div className="flex items-center justify-between text-xs text-[#a9adae]">
            <span>Progresso Médio</span>
            <CheckCircle2 className="h-4 w-4 text-[#68a46b]" />
          </div>
          <span className="text-2xl font-black text-[#68a46b] tabular-nums">
            {averageProgress}%
          </span>
          <span className="text-[12px] text-[#8a9092]">
            {completedOrders.length} de {workOrders.length} ordens concluídas
          </span>
        </div>

        <div className="flex flex-col gap-1.5 p-4 rounded-lg bg-[#1f1b14] border border-[#d3a548]/30">
          <div className="flex items-center justify-between text-xs text-[#d3a548]">
            <span>A Guardar Peças</span>
            <AlertTriangle className="h-4 w-4 text-[#d3a548]" />
          </div>
          <span className="text-2xl font-black text-[#f7d46d] tabular-nums">
            {waitingOrders.length} Viatura{waitingOrders.length === 1 ? "" : "s"}
          </span>
          <span className="text-[12px] text-[#a9adae]">
            {waitingOrders[0]
              ? `${waitingOrders[0].vehicleModel} (${waitingOrders[0].serviceTitle})`
              : "Sem espera de peças"}
          </span>
        </div>

        <div className="flex flex-col gap-1.5 p-4 rounded-lg bg-[#101314] border border-white/[0.08]">
          <div className="flex items-center justify-between text-xs text-[#a9adae]">
            <span>Horas Acumuladas</span>
            <Clock className="h-4 w-4 text-[#d3a548]" />
          </div>
          <span className="text-2xl font-black text-[#f1ede5] tabular-nums">
            {totalHours.toFixed(1)}h
          </span>
          <span className="text-[12px] text-[#8a9092]">
            Total registado em produção
          </span>
        </div>

        {showFinancials && (
          <div className="flex flex-col gap-1.5 p-4 rounded-lg bg-[#121914] border border-[#68a46b]/30">
            <div className="flex items-center justify-between text-xs text-[#8cc78f]">
              <span>Previsão a Ganhar</span>
              <TrendingUp className="h-4 w-4 text-[#68a46b]" />
            </div>
            <span className="text-2xl font-black text-[#9ed3a0] tabular-nums">
              {formatCurrency(forecastTotalWithVat)}
            </span>
            <span className="text-[12px] text-[#a9adae]">
              {forecastMargin > 0
                ? `Margem est.: ${formatCurrency(forecastMargin)}`
                : `${activeWorkOrders.length} obra(s) em curso`}
              {forecastPendingToReceive > 0 &&
              forecastPendingToReceive < forecastTotalWithVat
                ? ` · Por receber: ${formatCurrency(forecastPendingToReceive)}`
                : ""}
            </span>
          </div>
        )}
      </div>

      {feedback && (
        <div
          role={feedback.tone === "error" ? "alert" : "status"}
          className={`flex items-center justify-between gap-3 rounded-md border px-4 py-3 text-xs ${
            feedback.tone === "error"
              ? "border-[#f05a50]/30 bg-[#f05a50]/10 text-[#f8a19b]"
              : "border-[#68a46b]/30 bg-[#68a46b]/10 text-[#9ed3a0]"
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="cursor-pointer font-bold uppercase tracking-wide opacity-70 hover:opacity-100"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Agenda do Calendário ligada à Produção */}
      {calendarAppointments.length > 0 && (
        <div className="rounded-lg border border-white/[0.08] bg-[#101314] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setShowCalendarStrip((prev) => !prev)}
              className="flex items-center gap-2 text-left cursor-pointer"
            >
              <Calendar className="h-4 w-4 text-[#d3a548]" />
              <span className="text-xs font-bold uppercase tracking-wider text-[#f1ede5]">
                Agenda do Calendário ({calendarAppointments.length} próximos trabalhos)
              </span>
              {showCalendarStrip ? (
                <ChevronUp className="h-4 w-4 text-[#8a9092]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#8a9092]" />
              )}
            </button>
            <Link
              href="/calendar"
              className="text-xs font-semibold text-[#f7d46d] hover:underline"
            >
              Abrir Calendário →
            </Link>
          </div>

          {showCalendarStrip && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {calendarAppointments.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="rounded-md border border-white/[0.08] bg-[#0b0d0e] p-3 flex flex-col justify-between gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-[#f1ede5] block truncate">
                        {item.vehiclePlate
                          ? `${item.vehicleModel} (${item.vehiclePlate})`
                          : item.serviceTitle}
                      </span>
                      <span className="text-[11px] text-[#a9adae] block truncate">
                        {item.customerName ? `${item.customerName} · ` : ""}
                        {item.bayName}
                      </span>
                    </div>
                    <Badge
                      variant={item.hasActiveWorkOrder ? "success" : "outline"}
                      className="text-[10px] shrink-0"
                    >
                      {item.hasActiveWorkOrder ? "Em produção" : item.status}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.05]">
                    <span className="text-[11px] font-mono text-[#d3a548]">
                      {item.dateKey.slice(5).split("-").reverse().join("/")} · {item.startTime} ({item.estimatedHours}h)
                    </span>
                    {item.vehicleId && !item.hasActiveWorkOrder ? (
                      <Link
                        href={`/checkins/new?vehicleId=${item.vehicleId}${item.customerId ? `&customerId=${item.customerId}` : ""}`}
                        className="text-[11px] font-semibold text-[#8cc78f] hover:underline"
                      >
                        Iniciar Check-in →
                      </Link>
                    ) : (
                      <Link
                        href="/calendar"
                        className="text-[11px] text-[#8a9092] hover:text-[#f1ede5]"
                      >
                        Ver agenda
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Shared search */}
      <div className="relative w-full max-w-md">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8a9092]" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Pesquisar por OT, matrícula, modelo, cliente ou técnico..."
          aria-label="Pesquisar ordens de trabalho"
          className="w-full h-10 pl-10 pr-4 rounded-md bg-[#101314] border border-white/[0.08] focus:border-[#d3a548] text-sm text-[#f1ede5] placeholder-[#8a9092] transition-colors"
        />
      </div>

      {/* Kanban Board */}
      {viewMode === "kanban" && (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3">
          {KANBAN_COLUMNS.map((col) => {
            const columnOrders = searchedOrders.filter((wo) => wo.status === col.status);
            const isDropTarget = dropColumn === col.status;
            const columnRevenue = showFinancials
              ? columnOrders.reduce(
                  (acc, wo) => acc + (wo.estimatedTotalWithVat ?? 0),
                  0
                )
              : 0;

            return (
              <div
                key={col.status}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dropColumn !== col.status) setDropColumn(col.status);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setDropColumn(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const targetId = draggedId || e.dataTransfer.getData("text/plain");
                  setDraggedId(null);
                  setDropColumn(null);
                  if (targetId) void handleMoveCard(targetId, col.status);
                }}
                className={`flex flex-col gap-2 p-2.5 rounded-lg border min-h-[320px] transition-colors ${
                  isDropTarget
                    ? "bg-[#1f1b14]/60 border-[#d3a548]/60"
                    : "bg-[#0d0f10] border-white/[0.06]"
                }`}
              >
                <div className="flex flex-col gap-0.5 px-1 pt-1">
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-bold uppercase tracking-wider ${col.accent}`}>
                      {col.label}
                    </span>
                    <span className="text-[11px] font-mono text-[#8a9092]">
                      {columnOrders.length}
                    </span>
                  </div>
                  {showFinancials && columnRevenue > 0 && (
                    <span className="text-[11px] font-mono font-semibold text-[#8cc78f]">
                      {formatCurrency(columnRevenue)}
                    </span>
                  )}
                </div>

                {columnOrders.map((wo) => {
                  const isWaiting = wo.status === "waiting_parts";
                  const isPending = pendingId === wo.id;

                  return (
                    <div
                      key={wo.id}
                      draggable={!isPending}
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/plain", wo.id);
                        e.dataTransfer.effectAllowed = "move";
                        setDraggedId(wo.id);
                      }}
                      onDragEnd={() => {
                        setDraggedId(null);
                        setDropColumn(null);
                      }}
                      className={`cursor-grab active:cursor-grabbing p-3 rounded-md bg-[#101314] border transition-all select-none ${
                        isPending
                          ? "opacity-60 pointer-events-none border-[#d3a548]/60"
                          : draggedId === wo.id
                            ? "opacity-45 border-[#d3a548]"
                            : "border-white/[0.08] hover:border-[#d3a548]/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 mb-1">
                        <span className="font-mono font-black text-[11px] text-[#f7d46d]">
                          {wo.workOrderNumber}
                        </span>
                        <Badge variant={STATUS_BADGE[wo.status].variant} className="text-[10px]">
                          {STATUS_BADGE[wo.status].label}
                        </Badge>
                      </div>
                      <span className="text-xs font-bold text-[#f1ede5] block truncate">
                        {wo.vehicleModel}
                      </span>
                      <span className="text-[11px] text-[#8a9092] block truncate">
                        {wo.serviceTitle}
                      </span>
                      {(wo.materialCategory || wo.supplierName) && (
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          {wo.materialCategory && (
                            <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-[#d6d9d8]">
                              {getMaterialCategoryLabel(wo.materialCategory, true)}
                            </span>
                          )}
                          {wo.supplierName && (
                            <span className="rounded bg-[#d3a548]/10 border border-[#d3a548]/25 px-1.5 py-0.5 text-[10px] text-[#f7d46d]">
                              {wo.supplierName}
                            </span>
                          )}
                        </div>
                      )}
                      {showFinancials && wo.estimatedTotalWithVat !== undefined && (
                        <div className="mt-1.5 flex items-center justify-between gap-2 rounded bg-[#68a46b]/10 border border-[#68a46b]/20 px-2 py-1 text-[11px]">
                          <span className="font-mono font-bold text-[#9ed3a0]">
                            {formatCurrency(wo.estimatedTotalWithVat)}
                          </span>
                          {wo.estimatedMarginAmount !== undefined && (
                            <span className="text-[10px] text-[#8a9092] font-mono">
                              Margem {formatCurrency(wo.estimatedMarginAmount)}
                            </span>
                          )}
                        </div>
                      )}
                      {calendarByVehicleId.get(wo.vehicleId) && (
                        <Link
                          href="/calendar"
                          draggable={false}
                          className="mt-1.5 inline-flex items-center gap-1 rounded bg-[#6e93b5]/15 px-1.5 py-0.5 text-[10px] font-mono text-[#9ec0df] hover:bg-[#6e93b5]/25"
                        >
                          <Calendar className="h-2.5 w-2.5" />
                          <span>
                            {calendarByVehicleId
                              .get(wo.vehicleId)!
                              .dateKey.slice(5)
                              .split("-")
                              .reverse()
                              .join("/")}{" "}
                            · {calendarByVehicleId.get(wo.vehicleId)!.startTime} ·{" "}
                            {calendarByVehicleId.get(wo.vehicleId)!.bayName}
                          </span>
                        </Link>
                      )}
                      <div
                        className="relative h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden mt-2"
                        role="progressbar"
                        aria-valuenow={wo.progressPercentage}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`Progresso de ${wo.workOrderNumber}`}
                      >
                        <div
                          className={`h-full rounded-full ${
                            isWaiting ? "bg-[#f05a50]" : "bg-gradient-to-r from-[#d3a548] to-[#f7d46d]"
                          }`}
                          style={{ width: `${wo.progressPercentage}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between mt-1.5 text-[11px] text-[#8a9092]">
                        <span className="truncate">{wo.primaryTechnicianName}</span>
                        <span className="font-mono">{wo.progressPercentage}%</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-2">
                        <div className="flex items-center gap-1.5">
                          <Link
                            href={`/production/${wo.id}`}
                            draggable={false}
                            className="text-[11px] font-semibold text-[#d3a548] hover:underline"
                          >
                            Ficha →
                          </Link>
                          <button
                            type="button"
                            draggable={false}
                            onClick={() => setEditingOrder(wo)}
                            aria-label={`Editar ${wo.workOrderNumber}`}
                            title="Editar ficha"
                            className="p-1 rounded text-[#8a9092] hover:text-[#f7d46d] hover:bg-white/[0.05] cursor-pointer"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          {canManage && (
                            <button
                              type="button"
                              draggable={false}
                              onClick={() => setDeletingOrder(wo)}
                              aria-label={`Eliminar ${wo.workOrderNumber}`}
                              title="Eliminar obra"
                              className="p-1 rounded text-[#8a9092] hover:text-[#f8a19b] hover:bg-[#f05a50]/10 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                        <select
                          value={wo.status}
                          disabled={isPending}
                          aria-label={`Alterar estado de ${wo.workOrderNumber}`}
                          onChange={(e) => {
                            const next = e.target.value as WorkOrder["status"];
                            if (next !== wo.status) void handleMoveCard(wo.id, next);
                          }}
                          className="cursor-pointer rounded-sm border border-white/[0.08] bg-[#0d0f10] px-1.5 py-1 text-[10px] text-[#a9adae] hover:border-[#d3a548]/40 focus:border-[#d3a548] disabled:cursor-wait"
                        >
                          {KANBAN_COLUMNS.map((option) => (
                            <option key={option.status} value={option.status}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })}

                {columnOrders.length === 0 && (
                  <div className="flex-1 flex items-center justify-center p-4 text-[11px] text-[#5a6062] border border-dashed border-white/[0.06] rounded-sm">
                    Arrasta ordens para aqui
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* List View */}
      {viewMode === "list" && (
        <>
          {/* Controls Bar: Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <span className="text-xs text-[#8a9092]">
          {filteredOrders.length} de {workOrders.length} ordens
        </span>

        {/* Tabs */}
        <div className="flex items-center gap-1.5 p-1 rounded-md bg-[#101314] border border-white/[0.06] select-none">
          <button
            onClick={() => setActiveTab("all")}
            aria-pressed={activeTab === "all"}
            className={`px-3 py-1.5 rounded-sm text-xs font-medium transition-all cursor-pointer ${
              activeTab === "all"
                ? "bg-[#1f1b14] text-[#f7d46d] border border-[#d3a548]/40 shadow-sm"
                : "text-[#a9adae] hover:text-[#f1ede5]"
            }`}
          >
            Todos ({workOrders.length})
          </button>
          <button
            onClick={() => setActiveTab("in_progress")}
            aria-pressed={activeTab === "in_progress"}
            className={`px-3 py-1.5 rounded-sm text-xs font-medium transition-all cursor-pointer ${
              activeTab === "in_progress"
                ? "bg-[#1f1b14] text-[#f7d46d] border border-[#d3a548]/40 shadow-sm"
                : "text-[#a9adae] hover:text-[#f1ede5]"
            }`}
          >
            Em Produção ({totalActiveJobs})
          </button>
          <button
            onClick={() => setActiveTab("waiting_parts")}
            aria-pressed={activeTab === "waiting_parts"}
            className={`px-3 py-1.5 rounded-sm text-xs font-medium transition-all cursor-pointer ${
              activeTab === "waiting_parts"
                ? "bg-[#1f1b14] text-[#f7d46d] border border-[#d3a548]/40 shadow-sm"
                : "text-[#a9adae] hover:text-[#f1ede5]"
            }`}
          >
            A Guardar Peças ({waitingOrders.length})
          </button>
        </div>
      </div>

      {/* Work Orders List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredOrders.map((wo) => {
          const isWaiting = wo.status === "waiting_parts";
          const isPending = pendingId === wo.id;

          return (
            <Card
              key={wo.id}
              className={`flex flex-col justify-between p-5 bg-[#101314] border transition-all duration-150 ${
                isPending
                  ? "opacity-60 border-[#d3a548]/60"
                  : "border-white/[0.08] hover:border-white/20"
              }`}
            >
              <div>
                {/* Header: OT Number, Plate & Status */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-black text-sm text-[#f7d46d]">
                        {wo.workOrderNumber}
                      </span>
                      <div className="inline-flex items-center rounded-[4px] border border-white/20 bg-[#080a0b] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#f1ede5]">
                        <span className="text-[#6e93b5] mr-1 text-[11px] font-sans">P</span>
                        <span>{wo.vehiclePlate}</span>
                      </div>
                    </div>
                    <h3 className="font-bold text-sm text-[#f1ede5] line-clamp-1 mt-0.5">
                      {wo.vehicleModel}
                    </h3>
                  </div>

                  <Badge
                    variant={STATUS_BADGE[wo.status].variant}
                    className="text-[11px] shrink-0"
                  >
                    {STATUS_BADGE[wo.status].label}
                  </Badge>
                </div>

                {/* Service Title & Customer */}
                <div className="flex flex-col gap-0.5 mt-3 text-xs">
                  <span className="font-semibold text-[#f1ede5]">{wo.serviceTitle}</span>
                  <span className="text-[#a9adae]">Cliente: {wo.customerName}</span>
                  {(wo.materialCategory || wo.supplierName) && (
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      {wo.materialCategory && (
                        <span className="rounded bg-white/[0.06] px-2 py-0.5 text-[11px] text-[#d6d9d8]">
                          {getMaterialCategoryLabel(wo.materialCategory)}
                        </span>
                      )}
                      {wo.supplierName && (
                        <span className="rounded bg-[#d3a548]/10 border border-[#d3a548]/25 px-2 py-0.5 text-[11px] text-[#f7d46d]">
                          Fornecedor: {wo.supplierName}
                        </span>
                      )}
                    </div>
                  )}
                  {showFinancials && wo.estimatedTotalWithVat !== undefined && (
                    <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs">
                      <span className="font-mono font-bold text-[#9ed3a0]">
                        Previsão: {formatCurrency(wo.estimatedTotalWithVat)}
                      </span>
                      {wo.estimatedMarginAmount !== undefined && (
                        <span className="font-mono text-[#a9adae]">
                          · Margem est.: {formatCurrency(wo.estimatedMarginAmount)}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Progress Bar & Hours */}
                <div className="flex flex-col gap-1.5 mt-4 pt-3 border-t border-white/[0.04]">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#a9adae]">Progresso de Aplicação</span>
                    <span className="font-bold text-[#f1ede5] tabular-nums font-mono">
                      {wo.progressPercentage}%
                    </span>
                  </div>

                  <div className="relative h-2 w-full rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isWaiting
                          ? "bg-gradient-to-r from-[#f05a50] to-[#f78e85]"
                          : "bg-gradient-to-r from-[#d3a548] to-[#f7d46d]"
                      }`}
                      style={{ width: `${wo.progressPercentage}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[12px] text-[#8a9092] mt-1">
                    <div className="flex items-center gap-1">
                      <Wrench className="h-3 w-3 text-[#d3a548]" />
                      <span>{wo.primaryTechnicianName}</span>
                    </div>
                    <div className="flex items-center gap-1 font-mono">
                      <Clock className="h-3 w-3" />
                      <span>{wo.actualHoursSpent}h / {wo.estimatedHours}h previstas</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Footer Actions */}
              <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-white/[0.06] text-xs">
                {wo.checkinId ? (
                  <Link
                    href={`/checkins/${wo.checkinId}`}
                    className="font-semibold text-[#a9adae] hover:text-[#d3a548] transition-colors"
                  >
                    Ver Check-in
                  </Link>
                ) : (
                  <span className="text-[#5a6062]">Sem check-in</span>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setEditingOrder(wo)}
                    aria-label={`Editar ${wo.workOrderNumber}`}
                  >
                    <Pencil className="h-3.5 w-3.5 text-[#d3a548]" />
                    <span>Editar</span>
                  </Button>
                  {canManage && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeletingOrder(wo)}
                      aria-label={`Eliminar ${wo.workOrderNumber}`}
                      className="text-[#f8a19b] hover:bg-[#f05a50]/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  <Link href={`/production/${wo.id}`}>
                    <Button variant="outline" size="sm" className="bg-[#15191a]">
                      <Wrench className="h-3.5 w-3.5" />
                      <span>Ficha</span>
                    </Button>
                  </Link>
                  <Link href={`/production/${wo.id}/qc`}>
                    <Button variant="primary" size="sm" className="bg-[#d3a548] text-[#050606] font-bold">
                      <span>QC</span>
                    </Button>
                  </Link>
                </div>
              </div>
            </Card>
          );
        })}

        {filteredOrders.length === 0 && (
          <div className="col-span-full flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-white/[0.08] bg-[#101314]/50 px-6 py-12 text-center">
            <Search className="h-6 w-6 text-[#5a6062]" />
            <span className="text-sm font-semibold text-[#f1ede5]">
              Nenhuma ordem encontrada
            </span>
            <span className="text-xs text-[#8a9092]">
              Ajusta a pesquisa ou o filtro para ver outras ordens de trabalho.
            </span>
          </div>
        )}
      </div>
        </>
      )}

      {editingOrder && (
        <EditWorkOrderModal
          workOrder={editingOrder}
          technicians={technicians}
          showFinancials={showFinancials}
          pending={modalPending}
          onClose={() => setEditingOrder(null)}
          onSave={handleSaveOrderEdit}
        />
      )}

      {deletingOrder && (
        <DeleteWorkOrderModal
          workOrder={deletingOrder}
          pending={modalPending}
          onClose={() => setDeletingOrder(null)}
          onConfirm={handleConfirmDeleteOrder}
        />
      )}
    </div>
  );
}
