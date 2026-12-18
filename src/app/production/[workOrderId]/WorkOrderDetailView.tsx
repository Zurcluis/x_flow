"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  FileCheck,
  FileText,
  Layers,
  MessageSquare,
  Pencil,
  Receipt,
  Scissors,
  Send,
  ShieldCheck,
  ShoppingCart,
  Timer,
  Trash2,
  TrendingUp,
  User,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { WorkOrderPhaseStepper } from "@/components/xflow/production/WorkOrderPhaseStepper";
import { PhaseChecklistCard } from "@/components/xflow/production/PhaseChecklistCard";
import { TimesheetTracker } from "@/components/xflow/production/TimesheetTracker";
import { MaterialUsageWidget } from "@/components/xflow/production/MaterialUsageWidget";
import {
  DeleteWorkOrderModal,
  EditWorkOrderModal,
} from "@/components/xflow/production/EditWorkOrderModal";
import {
  MaterialUsage,
  PhaseKey,
  WorkOrderComment,
  WorkOrderLinkedRecords,
  WorkOrderPanelSummary,
  WorkOrderPhase,
  WorkOrderTimeEntry,
} from "@/domains/production/types";
import { WorkOrder } from "@/domains/checkins/types";
import { getMaterialCategoryLabel } from "@/domains/production/dossier";
import { panelLabel } from "@/domains/timebook/panels";
import { calculateRemnantAreaM2, type Material } from "@/domains/materials/types";
import { formatCurrency } from "@/lib/formatting";
import { useUrlState } from "@/lib/url-state";
import type { TechnicianOption } from "@/server/calendar";
import type { UpdateWorkOrderInput } from "@/server/production";
import {
  addTimeEntryAction,
  addWorkOrderCommentAction,
  completePhaseAction,
  deleteWorkOrderAction,
  deleteWorkOrderCommentAction,
  startPhaseAction,
  toggleChecklistItemAction,
  updateWorkOrderAction,
  updateWorkOrderStatusAction,
} from "@/app/actions/production";
import {
  listMaterialsAction,
  registerMaterialCutAction,
} from "@/app/actions/materials";

type DossierTab = "resumo" | "execucao" | "timebook" | "materiais";

const STATUS_OPTIONS: Array<{ value: WorkOrder["status"]; label: string }> = [
  { value: "draft", label: "Rascunho" },
  { value: "in_progress", label: "Em Curso" },
  { value: "waiting_parts", label: "A aguardar peças" },
  { value: "quality_control", label: "Controlo de Qualidade" },
  { value: "completed", label: "Concluído" },
];

const STATUS_BADGE_VARIANT: Record<
  WorkOrder["status"],
  "outline" | "in_progress" | "danger" | "success"
> = {
  draft: "outline",
  in_progress: "in_progress",
  waiting_parts: "danger",
  quality_control: "in_progress",
  completed: "success",
};

const APPT_STATUS_LABEL: Record<string, string> = {
  scheduled: "Agendada",
  confirmed: "Confirmada",
  in_progress: "Em curso",
  completed: "Concluída",
  cancelled: "Cancelada",
  no_show: "Não compareceu",
};

function formatDateTimePt(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString("pt-PT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDurationMinutes(minutes: number): string {
  const rounded = Math.round(minutes);
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

interface WorkOrderDetailViewProps {
  workOrder: WorkOrder;
  initialPhases: WorkOrderPhase[];
  initialTimeEntries: WorkOrderTimeEntry[];
  materialUsage: MaterialUsage[];
  initialComments: WorkOrderComment[];
  panelSummary: WorkOrderPanelSummary[];
  links: WorkOrderLinkedRecords;
  technicians: TechnicianOption[];
  currentUserName: string;
  currentUserProfileId: string;
  showFinancials: boolean;
  canManage: boolean;
}

export function WorkOrderDetailView({
  workOrder,
  initialPhases,
  initialTimeEntries,
  materialUsage,
  initialComments,
  panelSummary,
  links,
  technicians,
  currentUserName,
  currentUserProfileId,
  showFinancials,
  canManage,
}: WorkOrderDetailViewProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useUrlState<DossierTab>(
    "tab",
    "resumo",
    ["resumo", "execucao", "timebook", "materiais"]
  );
  const [phases, setPhases] = useState<WorkOrderPhase[]>(initialPhases);
  const firstActive =
    initialPhases.find((p) => p.status === "in_progress") ??
    initialPhases.find((p) => p.status !== "completed");
  const [activePhaseKey, setActivePhaseKey] = useState<PhaseKey>(
    firstActive?.phaseKey ?? initialPhases[0]?.phaseKey ?? "application"
  );
  const [timeEntries, setTimeEntries] =
    useState<WorkOrderTimeEntry[]>(initialTimeEntries);
  const [usages, setUsages] = useState<MaterialUsage[]>(materialUsage);
  const [comments, setComments] = useState<WorkOrderComment[]>(initialComments);
  const [commentInput, setCommentInput] = useState("");
  const [lastSynced, setLastSynced] = useState({
    phases: initialPhases,
    timeEntries: initialTimeEntries,
    materialUsage,
    comments: initialComments,
  });
  if (
    lastSynced.phases !== initialPhases ||
    lastSynced.timeEntries !== initialTimeEntries ||
    lastSynced.materialUsage !== materialUsage ||
    lastSynced.comments !== initialComments
  ) {
    setLastSynced({
      phases: initialPhases,
      timeEntries: initialTimeEntries,
      materialUsage,
      comments: initialComments,
    });
    setPhases(initialPhases);
    setTimeEntries(initialTimeEntries);
    setUsages(materialUsage);
    setComments(initialComments);
  }

  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showCutModal, setShowCutModal] = useState(false);
  const [stockMaterials, setStockMaterials] = useState<Material[]>([]);
  const [cutForm, setCutForm] = useState({
    materialId: materialUsage[0]?.materialId ?? "",
    metersCut: "3.0",
    estimatedMeters: "3.0",
    notes: "",
    saveRemnant: false,
    remnantWidthCm: "60",
    remnantLengthCm: "120",
    remnantLocation: "Estante A · Tubo 2",
  });

  const activePhase =
    phases.find((p) => p.phaseKey === activePhaseKey) || phases[0];

  const materialCategoryLabel = getMaterialCategoryLabel(workOrder.materialCategory);
  const totalPanelMinutes = panelSummary.reduce((acc, p) => acc + p.totalMinutes, 0);
  const totalTimesheetHours = timeEntries.reduce((acc, t) => acc + t.hoursSpent, 0);
  const totalMetersUsed = usages.reduce((acc, u) => acc + u.actualMeters, 0);
  const distinctSuppliersFromUsage = Array.from(
    new Set(
      [
        workOrder.supplierName,
        ...usages.map((u) => u.supplierName),
      ].filter((s): s is string => Boolean(s && s.trim()))
    )
  );

  const statusLabel =
    STATUS_OPTIONS.find((opt) => opt.value === workOrder.status)?.label ??
    workOrder.status;

  const handleStatusChange = async (nextStatus: WorkOrder["status"]) => {
    if (pending || nextStatus === workOrder.status) return;
    setPending(true);
    setFeedback(null);
    try {
      const result = await updateWorkOrderStatusAction(workOrder.id, nextStatus);
      if (!result.ok) {
        setFeedback({
          tone: "error",
          message: result.error || "Não foi possível alterar o estado.",
        });
        return;
      }
      setFeedback({ tone: "success", message: "Estado atualizado." });
      router.refresh();
    } finally {
      setPending(false);
    }
  };

  const handleSaveEdit = async (input: UpdateWorkOrderInput) => {
    if (pending) return;
    setPending(true);
    setFeedback(null);
    try {
      const result = await updateWorkOrderAction(workOrder.id, input);
      if (!result.ok) {
        setFeedback({
          tone: "error",
          message: result.error || "Não foi possível guardar a ficha.",
        });
        return;
      }
      setShowEditModal(false);
      setFeedback({ tone: "success", message: "Ficha da obra atualizada." });
      router.refresh();
    } finally {
      setPending(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (pending) return;
    setPending(true);
    setFeedback(null);
    try {
      const result = await deleteWorkOrderAction(workOrder.id);
      if (!result.ok) {
        setShowDeleteModal(false);
        setFeedback({
          tone: "error",
          message: result.error || "Não foi possível eliminar a obra.",
        });
        return;
      }
      router.push("/production");
      router.refresh();
    } finally {
      setPending(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentInput.trim();
    if (pending || !trimmed) return;
    setPending(true);
    setFeedback(null);
    try {
      const result = await addWorkOrderCommentAction(workOrder.id, trimmed);
      if (!result.ok) {
        setFeedback({
          tone: "error",
          message: result.error || "Não foi possível enviar o comentário.",
        });
        return;
      }
      setComments((prev) => [result.comment, ...prev]);
      setCommentInput("");
      router.refresh();
    } finally {
      setPending(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (pending) return;
    setPending(true);
    setFeedback(null);
    try {
      const result = await deleteWorkOrderCommentAction(workOrder.id, commentId);
      if (!result.ok) {
        setFeedback({
          tone: "error",
          message: result.error || "Não foi possível eliminar o comentário.",
        });
        return;
      }
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      router.refresh();
    } finally {
      setPending(false);
    }
  };

  const openMaterialCutModal = async (preferredMaterialId?: string) => {
    let loaded = stockMaterials;
    if (loaded.length === 0) {
      try {
        const res = await listMaterialsAction();
        if (res.ok) {
          loaded = res.materials;
          setStockMaterials(res.materials);
        }
      } catch {
        // ignore offline fallback
      }
    }
    const chosenId =
      preferredMaterialId ||
      cutForm.materialId ||
      loaded[0]?.id ||
      usages[0]?.materialId ||
      "";
    setCutForm((prev) => ({
      ...prev,
      materialId: chosenId,
    }));
    setShowCutModal(true);
  };

  const handleRegisterWorkOrderCut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pending || !cutForm.materialId) return;
    setPending(true);
    setFeedback(null);

    const metersCut = Number(cutForm.metersCut);
    const estimatedMeters = Number(cutForm.estimatedMeters) || metersCut;

    try {
      const result = await registerMaterialCutAction({
        materialId: cutForm.materialId,
        metersCut,
        estimatedMeters,
        workOrderId: workOrder.id,
        notes: cutForm.notes || undefined,
        createRemnant: cutForm.saveRemnant
          ? {
              widthCm: Number(cutForm.remnantWidthCm),
              lengthCm: Number(cutForm.remnantLengthCm),
              location: cutForm.remnantLocation,
              notes: cutForm.notes || undefined,
            }
          : undefined,
      });

      if (!result.ok) {
        setFeedback({
          tone: "error",
          message: result.error || "Não foi possível registar o consumo de película.",
        });
        return;
      }

      const mat = stockMaterials.find((m) => m.id === cutForm.materialId);
      const scrapPercentage =
        estimatedMeters > 0 && metersCut > estimatedMeters
          ? Math.round(((metersCut - estimatedMeters) / estimatedMeters) * 10000) /
            100
          : 0;

      const optimisticUsage: MaterialUsage = {
        id: `mu-${Date.now()}`,
        workOrderId: workOrder.id,
        materialId: cutForm.materialId,
        materialName: mat
          ? `${mat.brand} ${mat.name}`
          : usages[0]?.materialName || "Película Registada",
        batchNumber:
          mat?.batches?.[0]?.batchNumber ||
          usages[0]?.batchNumber ||
          "LOTE-OFICINA",
        supplierName: mat?.supplierName,
        estimatedMeters,
        actualMeters: metersCut,
        scrapPercentage,
        rollWidthMeters: mat?.rollWidthMeters ?? 1.52,
        costPerMeter: mat?.costPerMeter ?? 0,
      };

      setUsages((prev) => [optimisticUsage, ...prev]);
      setShowCutModal(false);
      setFeedback({
        tone: "success",
        message: `Consumo de ${metersCut} m registado na obra e descontado do stock.`,
      });
      router.refresh();
    } catch (error) {
      setFeedback({
        tone: "error",
        message:
          error instanceof Error
            ? error.message
            : "Erro ao registar consumo de película.",
      });
    } finally {
      setPending(false);
    }
  };

  const handleToggleChecklistItem = async (itemId: string) => {
    const item = phases.flatMap((p) => p.checklist).find((c) => c.id === itemId);
    if (!item || pending) return;
    const nextState = !item.isCompleted;
    const previousPhases = phases;
    setPending(true);
    setFeedback(null);

    setPhases((prev) =>
      prev.map((phase) => {
        if (phase.phaseKey !== activePhaseKey) return phase;
        return {
          ...phase,
          checklist: phase.checklist.map((entry) =>
            entry.id === itemId
              ? {
                  ...entry,
                  isCompleted: nextState,
                  completedByName: nextState ? currentUserName : undefined,
                  completedAt: nextState
                    ? new Date().toISOString().slice(0, 16)
                    : undefined,
                }
              : entry
          ),
        };
      })
    );

    try {
      const result = await toggleChecklistItemAction(
        workOrder.id,
        itemId,
        nextState
      );
      if (!result.ok) {
        setPhases(previousPhases);
        setFeedback({
          tone: "error",
          message:
            result.error || "Não foi possível atualizar o item de checklist.",
        });
        return;
      }
      router.refresh();
    } catch (error) {
      setPhases(previousPhases);
      setFeedback({
        tone: "error",
        message:
          error instanceof Error
            ? error.message
            : "Não foi possível atualizar o item de checklist.",
      });
    } finally {
      setPending(false);
    }
  };

  const handleCompletePhase = async (phaseKey: string) => {
    const phase = phases.find((p) => p.phaseKey === phaseKey);
    if (!phase || pending) return;

    const previousPhases = phases;
    setPending(true);
    setFeedback(null);

    setPhases((prev) =>
      prev.map((p) =>
        p.phaseKey === phaseKey
          ? {
              ...p,
              status: "completed" as const,
              completedAt: new Date().toISOString().slice(0, 16),
            }
          : p
      )
    );

    try {
      const result = await completePhaseAction(workOrder.id, phase.id);
      if (!result.ok) {
        setPhases(previousPhases);
        setFeedback({
          tone: "error",
          message: result.error || "Não foi possível concluir a fase.",
        });
        return;
      }

      const currentIndex = previousPhases.findIndex(
        (p) => p.phaseKey === phaseKey
      );
      if (currentIndex >= 0 && currentIndex < previousPhases.length - 1) {
        const next = previousPhases[currentIndex + 1];
        setActivePhaseKey(next.phaseKey);
        const startResult = await startPhaseAction(workOrder.id, next.id);
        if (!startResult.ok) {
          setFeedback({
            tone: "error",
            message:
              startResult.error ||
              "Fase concluída, mas não foi possível iniciar a seguinte.",
          });
        }
      }
      router.refresh();
    } catch (error) {
      setPhases(previousPhases);
      setFeedback({
        tone: "error",
        message:
          error instanceof Error
            ? error.message
            : "Não foi possível concluir a fase.",
      });
    } finally {
      setPending(false);
    }
  };

  const handleAddTimeEntry = async (entry: {
    technicianName: string;
    hours: number;
    notes: string;
  }) => {
    if (pending) return;
    setPending(true);
    setFeedback(null);
    try {
      const result = await addTimeEntryAction(
        workOrder.id,
        activePhaseKey,
        entry.hours,
        entry.notes || undefined
      );
      if (!result.ok) {
        setFeedback({
          tone: "error",
          message: result.error || "Não foi possível registar as horas.",
        });
        return;
      }
      const newEntry: WorkOrderTimeEntry = {
        id: `te-${Date.now()}`,
        workOrderId: workOrder.id,
        phaseKey: activePhaseKey,
        technicianName: currentUserName,
        hoursSpent: entry.hours,
        notes: entry.notes,
        createdAt: new Date().toISOString().slice(0, 16),
      };
      setTimeEntries((prev) => [newEntry, ...prev]);
      setFeedback({ tone: "success", message: "Registo de horas adicionado." });
      router.refresh();
    } catch (error) {
      setFeedback({
        tone: "error",
        message:
          error instanceof Error
            ? error.message
            : "Não foi possível registar as horas.",
      });
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 pb-12">
      {/* Back button */}
      <div>
        <Link
          href="/production"
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#a9adae] hover:text-[#f7d46d] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar ao Quadro de Produção</span>
        </Link>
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

      {/* Hero Header */}
      <div className="flex flex-col gap-4 p-5 sm:p-6 rounded-[20px] bg-[#101314] border border-white/[0.08]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono font-black text-xl sm:text-2xl text-[#f7d46d]">
                {workOrder.workOrderNumber}
              </span>
              <Link
                href={`/vehicles/${workOrder.vehicleId}`}
                className="inline-flex items-center rounded-[6px] border border-white/20 bg-[#080a0b] px-2.5 py-0.5 font-mono text-xs font-bold text-[#f1ede5] hover:border-[#d3a548]"
              >
                <span className="text-[#6e93b5] mr-1 text-[11px] font-sans">P</span>
                <span>{workOrder.vehiclePlate}</span>
              </Link>
              <h1 className="text-xl sm:text-2xl font-bold text-[#f1ede5]">
                {workOrder.vehicleModel}
              </h1>
              <Badge variant={STATUS_BADGE_VARIANT[workOrder.status]} className="text-xs">
                {statusLabel} ({workOrder.progressPercentage}%)
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#a9adae]">
              <span>
                Serviço: <strong className="text-[#f1ede5]">{workOrder.serviceTitle}</strong>
              </span>
              <span>·</span>
              <span>
                Cliente:{" "}
                <Link
                  href={`/customers/${workOrder.customerId}`}
                  className="text-[#f1ede5] font-semibold hover:text-[#f7d46d] hover:underline"
                >
                  {workOrder.customerName}
                </Link>
              </span>
              <span>·</span>
              <span>
                Técnico:{" "}
                <strong className="text-[#f1ede5]">{workOrder.primaryTechnicianName}</strong>
              </span>
              {(materialCategoryLabel || workOrder.supplierName) && (
                <>
                  <span>·</span>
                  <span className="text-[#f7d46d] font-medium">
                    {[materialCategoryLabel, workOrder.supplierName]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={workOrder.status}
              disabled={pending}
              aria-label="Estado da obra"
              onChange={(e) =>
                void handleStatusChange(e.target.value as WorkOrder["status"])
              }
              className="h-9 px-2.5 rounded-md border border-white/10 bg-[#0c0f10] text-xs font-medium text-[#f1ede5] focus:border-[#d3a548] cursor-pointer"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowEditModal(true)}
            >
              <Pencil className="h-3.5 w-3.5 text-[#d3a548]" />
              <span>Editar</span>
            </Button>

            <Link href={`/production/${workOrder.id}/qc`}>
              <Button variant="primary" size="sm">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>QC</span>
              </Button>
            </Link>

            {canManage && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowDeleteModal(true)}
                className="border-[#f05a50]/35 text-[#f8a19b] hover:bg-[#f05a50]/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Eliminar</span>
              </Button>
            )}
          </div>
        </div>

        {/* Compact Quick Links Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/[0.06] text-[11px]">
          <span className="text-[#8a9092] font-semibold uppercase tracking-wider mr-1">
            Ligações:
          </span>
          <Link
            href={`/customers/${workOrder.customerId}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0c0f10] border border-white/[0.08] text-[#f1ede5] hover:border-[#d3a548]/50"
          >
            <User className="h-3 w-3 text-[#d3a548]" />
            <span>Cliente</span>
          </Link>
          <Link
            href={`/vehicles/${workOrder.vehicleId}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0c0f10] border border-white/[0.08] text-[#f1ede5] hover:border-[#d3a548]/50"
          >
            <Car className="h-3 w-3 text-[#d3a548]" />
            <span>Viatura</span>
          </Link>
          <Link
            href={`/calendar?nova=1&vehicleId=${workOrder.vehicleId}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0c0f10] border border-white/[0.08] text-[#f1ede5] hover:border-[#d3a548]/50"
          >
            <Calendar className="h-3 w-3 text-[#d3a548]" />
            <span>
              Agenda{links.appointments.length > 0 ? ` (${links.appointments.length})` : ""}
            </span>
          </Link>
          <Link
            href={`/time-book?workOrderId=${workOrder.id}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0c0f10] border border-white/[0.08] text-[#f1ede5] hover:border-[#d3a548]/50"
          >
            <Timer className="h-3 w-3 text-[#d3a548]" />
            <span>Time Book</span>
          </Link>
          {links.quote && (
            <Link
              href={`/quotes/${links.quote.id}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0c0f10] border border-white/[0.08] text-[#f1ede5] hover:border-[#d3a548]/50"
            >
              <FileText className="h-3 w-3 text-[#d3a548]" />
              <span>{links.quote.quoteNumber}</span>
            </Link>
          )}
          {links.checkin && (
            <Link
              href={`/checkins/${links.checkin.id}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0c0f10] border border-white/[0.08] text-[#f1ede5] hover:border-[#d3a548]/50"
            >
              <FileCheck className="h-3 w-3 text-[#d3a548]" />
              <span>Check-in</span>
            </Link>
          )}
          <Link
            href="/stock?tab=orders"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0c0f10] border border-white/[0.08] text-[#f1ede5] hover:border-[#d3a548]/50"
          >
            <ShoppingCart className="h-3 w-3 text-[#d3a548]" />
            <span>Fornecedores</span>
          </Link>
          {links.deliveries[0] && (
            <Link
              href={`/deliveries/${links.deliveries[0].id}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#68a46b]/10 border border-[#68a46b]/30 text-[#9ed3a0]"
            >
              <CheckCircle2 className="h-3 w-3" />
              <span>Entrega</span>
            </Link>
          )}
          {links.invoices[0] && (
            <Link
              href={`/invoices/${links.invoices[0].id}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0c0f10] border border-white/[0.08] text-[#f1ede5] hover:border-[#d3a548]/50"
            >
              <Receipt className="h-3 w-3 text-[#68a46b]" />
              <span>{links.invoices[0].invoiceNumber}</span>
            </Link>
          )}
        </div>
      </div>

      {/* 4 Clean Tabs */}
      <div
        className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg bg-[#101314] border border-white/[0.06] self-start"
        role="tablist"
        aria-label="Secções da ficha da obra"
      >
        {(
          [
            { key: "resumo", label: "Resumo & Notas", count: comments.length },
            { key: "execucao", label: "Fases & Checklist", count: phases.length },
            { key: "timebook", label: "Time Book & Horas", count: panelSummary.length + timeEntries.length },
            { key: "materiais", label: "Materiais & Fornecedores", count: usages.length },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.key)}
              className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? "bg-[#1f1b14] text-[#f7d46d] border border-[#d3a548]/40"
                  : "text-[#a9adae] hover:text-[#f1ede5] border border-transparent"
              }`}
            >
              <span>{tab.label}</span>
              {tab.count > 0 && (
                <span className="ml-1.5 text-[10px] font-mono opacity-75">
                  ({tab.count})
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: RESUMO, O QUE FOI FEITO, NOTAS, COMENTÁRIOS & LIGAÇÕES */}
      {activeTab === "resumo" && (
        <div className="flex flex-col gap-5">
          {/* 4 Simple Summary KPIs */}
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${
              showFinancials ? "lg:grid-cols-4" : "lg:grid-cols-3"
            }`}
          >
            <div className="p-4 rounded-xl bg-[#101314] border border-white/[0.08] flex flex-col gap-1">
              <span className="text-[11px] uppercase tracking-wider text-[#a9adae] flex items-center justify-between">
                <span>Progresso</span>
                <Layers className="h-3.5 w-3.5 text-[#d3a548]" />
              </span>
              <span className="text-2xl font-black text-[#f1ede5] tabular-nums">
                {workOrder.progressPercentage}%
              </span>
              <span className="text-[11px] text-[#8a9092]">
                {phases.filter((p) => p.status === "completed").length} de {phases.length} fases concluídas
              </span>
            </div>

            <div className="p-4 rounded-xl bg-[#101314] border border-white/[0.08] flex flex-col gap-1">
              <span className="text-[11px] uppercase tracking-wider text-[#a9adae] flex items-center justify-between">
                <span>Time Book & Horas</span>
                <Clock className="h-3.5 w-3.5 text-[#d3a548]" />
              </span>
              <span className="text-2xl font-black text-[#f1ede5] tabular-nums">
                {totalPanelMinutes > 0
                  ? formatDurationMinutes(totalPanelMinutes)
                  : `${totalTimesheetHours.toFixed(1)}h`}
              </span>
              <span className="text-[11px] text-[#8a9092]">
                Previsto: {workOrder.estimatedHours}h · {panelSummary.length} peça(s) cronometrada(s)
              </span>
            </div>

            <div className="p-4 rounded-xl bg-[#101314] border border-white/[0.08] flex flex-col gap-1">
              <span className="text-[11px] uppercase tracking-wider text-[#a9adae] flex items-center justify-between">
                <span>Material & Fornecedor</span>
                <Building2 className="h-3.5 w-3.5 text-[#d3a548]" />
              </span>
              <span className="text-base font-bold text-[#f1ede5] truncate mt-1">
                {materialCategoryLabel ?? "Por definir"}
              </span>
              <span className="text-[11px] text-[#a9adae] truncate">
                {distinctSuppliersFromUsage.length > 0
                  ? distinctSuppliersFromUsage.join(", ")
                  : "Sem fornecedor associado"}
                {totalMetersUsed > 0 ? ` · ${totalMetersUsed.toFixed(1)} m usados` : ""}
              </span>
            </div>

            {showFinancials && (
              <div className="p-4 rounded-xl bg-[#121914] border border-[#68a46b]/30 flex flex-col gap-1">
                <span className="text-[11px] uppercase tracking-wider text-[#8cc78f] flex items-center justify-between">
                  <span>Valor Previsto</span>
                  <TrendingUp className="h-3.5 w-3.5 text-[#68a46b]" />
                </span>
                <span className="text-2xl font-black text-[#9ed3a0] tabular-nums">
                  {workOrder.estimatedTotalWithVat !== undefined
                    ? formatCurrency(workOrder.estimatedTotalWithVat)
                    : "—"}
                </span>
                <span className="text-[11px] text-[#a9adae]">
                  {workOrder.estimatedMarginAmount !== undefined
                    ? `Margem est.: ${formatCurrency(workOrder.estimatedMarginAmount)}`
                    : "Define o valor em Editar"}
                  {workOrder.depositPaidAmount && workOrder.depositPaidAmount > 0
                    ? ` · Sinal pago: ${formatCurrency(workOrder.depositPaidAmount)}`
                    : ""}
                </span>
              </div>
            )}
          </div>

          {/* 2-Column Main Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: O que foi feito, Notas & Comentários */}
            <div className="lg:col-span-7 flex flex-col gap-5">
              {/* Work Done & Notes Card */}
              <div className="p-5 rounded-xl bg-[#101314] border border-white/[0.08] flex flex-col gap-4">
                <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
                  <div>
                    <h2 className="text-sm font-bold text-[#f1ede5]">
                      O que foi feito & Notas
                    </h2>
                    <p className="text-[11px] text-[#8a9092]">
                      Fica tudo registado na ficha desta obra para consulta futura.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowEditModal(true)}
                  >
                    <Pencil className="h-3.5 w-3.5 text-[#d3a548]" />
                    <span>Editar</span>
                  </Button>
                </div>

                <div className="flex flex-col gap-3 text-xs">
                  <div>
                    <span className="text-[11px] uppercase tracking-wider font-semibold text-[#d3a548] block mb-1">
                      Trabalho Realizado
                    </span>
                    {workOrder.workDoneSummary ? (
                      <p className="text-[#f1ede5] whitespace-pre-wrap leading-relaxed bg-[#0b0d0e] border border-white/[0.06] rounded-md p-3">
                        {workOrder.workDoneSummary}
                      </p>
                    ) : (
                      <p className="text-[#8a9092] italic">
                        Ainda sem resumo registado. Clica em &ldquo;Editar&rdquo; para anotar o que foi feito nesta viatura.
                      </p>
                    )}
                  </div>

                  <div>
                    <span className="text-[11px] uppercase tracking-wider font-semibold text-[#a9adae] block mb-1">
                      Notas Internas
                    </span>
                    {workOrder.internalNotes ? (
                      <p className="text-[#d6d9d8] whitespace-pre-wrap leading-relaxed bg-[#0b0d0e] border border-white/[0.06] rounded-md p-3">
                        {workOrder.internalNotes}
                      </p>
                    ) : (
                      <p className="text-[#8a9092] italic">Sem notas internas.</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Comments Card */}
              <div className="p-5 rounded-xl bg-[#101314] border border-white/[0.08] flex flex-col gap-4">
                <div className="flex items-center gap-2 pb-3 border-b border-white/[0.06]">
                  <MessageSquare className="h-4 w-4 text-[#d3a548]" />
                  <h2 className="text-sm font-bold text-[#f1ede5]">
                    Comentários ({comments.length})
                  </h2>
                </div>

                <form onSubmit={handleAddComment} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    placeholder="Escreve um comentário rápido (ex: cliente pediu acabamento mate no espelho)..."
                    className="flex-1 h-10 px-3 rounded-md bg-[#0b0d0e] border border-white/10 text-xs text-[#f1ede5] placeholder-[#8a9092] focus:border-[#d3a548] outline-none"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={pending || !commentInput.trim()}
                    className="h-10"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Enviar</span>
                  </Button>
                </form>

                {comments.length > 0 ? (
                  <div className="flex flex-col gap-2.5">
                    {comments.map((comment) => {
                      const canDeleteComment =
                        canManage ||
                        (Boolean(currentUserProfileId) &&
                          comment.authorProfileId === currentUserProfileId);
                      return (
                        <div
                          key={comment.id}
                          className="p-3 rounded-lg bg-[#0b0d0e] border border-white/[0.06] flex items-start justify-between gap-3 text-xs"
                        >
                          <div className="flex flex-col gap-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-[#f1ede5]">
                                {comment.authorName}
                              </span>
                              <span className="text-[11px] font-mono text-[#8a9092]">
                                {formatDateTimePt(comment.createdAt)}
                              </span>
                            </div>
                            <p className="text-[#d6d9d8] whitespace-pre-wrap break-words leading-relaxed">
                              {comment.body}
                            </p>
                          </div>
                          {canDeleteComment && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteComment(comment.id)}
                              aria-label="Eliminar comentário"
                              className="p-1 text-[#8a9092] hover:text-[#f8a19b] cursor-pointer shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-[#8a9092] italic">
                    Ainda sem comentários nesta obra.
                  </p>
                )}
              </div>
            </div>

            {/* Right: Agenda & Documentos Ligados */}
            <div className="lg:col-span-5 flex flex-col gap-5">
              {/* Cliente & Viatura */}
              <div className="p-5 rounded-xl bg-[#101314] border border-white/[0.08] flex flex-col gap-3 text-xs">
                <h2 className="text-sm font-bold text-[#f1ede5] pb-2 border-b border-white/[0.06]">
                  Cliente & Viatura
                </h2>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] text-[#8a9092] block">Cliente</span>
                    <span className="font-semibold text-[#f1ede5]">{links.customer?.name}</span>
                    {links.customer?.phone && (
                      <span className="block text-[11px] text-[#a9adae] font-mono">
                        {links.customer.phone}
                      </span>
                    )}
                  </div>
                  <Link
                    href={`/customers/${workOrder.customerId}`}
                    className="text-[11px] font-semibold text-[#f7d46d] hover:underline"
                  >
                    Abrir ficha →
                  </Link>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.05]">
                  <div>
                    <span className="text-[11px] text-[#8a9092] block">Viatura</span>
                    <span className="font-semibold text-[#f1ede5]">
                      {links.vehicle?.makeModel} ({links.vehicle?.plate})
                    </span>
                    {links.vehicle?.color && (
                      <span className="block text-[11px] text-[#a9adae]">
                        Cor: {links.vehicle.color}
                      </span>
                    )}
                  </div>
                  <Link
                    href={`/vehicles/${workOrder.vehicleId}`}
                    className="text-[11px] font-semibold text-[#f7d46d] hover:underline"
                  >
                    Passaporte →
                  </Link>
                </div>
              </div>

              {/* Agenda */}
              <div className="p-5 rounded-xl bg-[#101314] border border-white/[0.08] flex flex-col gap-3 text-xs">
                <div className="flex items-center justify-between pb-2 border-b border-white/[0.06]">
                  <h2 className="text-sm font-bold text-[#f1ede5]">Agenda</h2>
                  <Link
                    href={`/calendar?nova=1&vehicleId=${workOrder.vehicleId}`}
                    className="text-[11px] font-semibold text-[#f7d46d] hover:underline"
                  >
                    + Agendar
                  </Link>
                </div>
                {links.appointments.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    {links.appointments.slice(0, 4).map((appt) => (
                      <Link
                        key={appt.id}
                        href="/calendar"
                        className="p-2.5 rounded-md bg-[#0b0d0e] border border-white/[0.06] hover:border-[#d3a548]/40 flex items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-mono text-[#f7d46d] block">
                            {formatDateTimePt(appt.startTime)}
                          </span>
                          <span className="text-[11px] text-[#a9adae]">
                            {appt.bayName} · {appt.estimatedHours}h
                          </span>
                        </div>
                        <Badge variant="outline" className="text-[10px]">
                          {APPT_STATUS_LABEL[appt.status] ?? appt.status}
                        </Badge>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="text-[#8a9092] italic">
                    Sem marcações associadas a esta viatura.
                  </p>
                )}
              </div>

              {/* Documentos Ligados */}
              <div className="p-5 rounded-xl bg-[#101314] border border-white/[0.08] flex flex-col gap-2.5 text-xs">
                <h2 className="text-sm font-bold text-[#f1ede5] pb-2 border-b border-white/[0.06]">
                  Documentos & Pós-Venda
                </h2>

                <div className="flex items-center justify-between py-1">
                  <span className="text-[#a9adae]">Orçamento</span>
                  {links.quote ? (
                    <Link
                      href={`/quotes/${links.quote.id}`}
                      className="font-semibold text-[#f7d46d] hover:underline"
                    >
                      {links.quote.quoteNumber}
                      {showFinancials && links.quote.totalWithVat !== undefined
                        ? ` (${formatCurrency(links.quote.totalWithVat)})`
                        : ""}
                    </Link>
                  ) : (
                    <span className="text-[#5a6062]">Sem orçamento ligado</span>
                  )}
                </div>

                <div className="flex items-center justify-between py-1 border-t border-white/[0.05]">
                  <span className="text-[#a9adae]">Check-in</span>
                  {links.checkin ? (
                    <Link
                      href={`/checkins/${links.checkin.id}`}
                      className="font-semibold text-[#f7d46d] hover:underline"
                    >
                      Abrir check-in →
                    </Link>
                  ) : (
                    <Link
                      href={`/checkins/new?vehicleId=${workOrder.vehicleId}&customerId=${workOrder.customerId}`}
                      className="text-[#8cc78f] hover:underline"
                    >
                      + Fazer check-in
                    </Link>
                  )}
                </div>

                <div className="flex items-center justify-between py-1 border-t border-white/[0.05]">
                  <span className="text-[#a9adae]">Controlo de Qualidade</span>
                  <Link
                    href={`/production/${workOrder.id}/qc`}
                    className="font-semibold text-[#f7d46d] hover:underline"
                  >
                    {links.qcInspection?.certificateNumber ?? "Abrir QC →"}
                  </Link>
                </div>

                <div className="flex items-center justify-between py-1 border-t border-white/[0.05]">
                  <span className="text-[#a9adae]">Entrega</span>
                  {links.deliveries[0] ? (
                    <Link
                      href={`/deliveries/${links.deliveries[0].id}`}
                      className="font-semibold text-[#9ed3a0] hover:underline"
                    >
                      Ver entrega →
                    </Link>
                  ) : workOrder.status === "completed" ? (
                    <Link href="/deliveries/new" className="text-[#8cc78f] hover:underline">
                      + Registar entrega
                    </Link>
                  ) : (
                    <span className="text-[#5a6062]">Pendente</span>
                  )}
                </div>

                {links.invoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between py-1 border-t border-white/[0.05]"
                  >
                    <span className="text-[#a9adae]">Fatura</span>
                    <Link
                      href={`/invoices/${inv.id}`}
                      className="font-semibold text-[#f7d46d] hover:underline"
                    >
                      {inv.invoiceNumber}
                      {showFinancials && inv.totalAmount !== undefined
                        ? ` (${formatCurrency(inv.totalAmount)})`
                        : ""}
                    </Link>
                  </div>
                ))}

                {links.warranties.map((w) => (
                  <div
                    key={w.id}
                    className="flex items-center justify-between py-1 border-t border-white/[0.05]"
                  >
                    <span className="text-[#a9adae]">Garantia ({w.warrantyYears} anos)</span>
                    <Link
                      href={`/warranties/${w.id}`}
                      className="font-semibold text-[#9ed3a0] hover:underline"
                    >
                      {w.certificateNumber}
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FASES & CHECKLIST */}
      {activeTab === "execucao" && (
        <div className="flex flex-col gap-5">
          <WorkOrderPhaseStepper
            phases={phases}
            activePhaseKey={activePhaseKey}
            onSelectPhase={setActivePhaseKey}
          />
          {activePhase && (
            <PhaseChecklistCard
              phase={activePhase}
              disabled={pending}
              onToggleItem={handleToggleChecklistItem}
              onCompletePhase={handleCompletePhase}
            />
          )}
        </div>
      )}

      {/* TAB 3: TIME BOOK & HORAS */}
      {activeTab === "timebook" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 flex flex-col gap-4">
            <div className="p-5 rounded-xl bg-[#101314] border border-white/[0.08] flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/[0.06]">
                <div>
                  <h2 className="text-sm font-bold text-[#f1ede5]">
                    Time Book por Peça
                  </h2>
                  <p className="text-xs text-[#8a9092]">
                    Tempos reais cronometrados nesta obra:{" "}
                    <strong className="text-[#f7d46d]">
                      {formatDurationMinutes(totalPanelMinutes)}
                    </strong>
                  </p>
                </div>
                <Link href={`/time-book?workOrderId=${workOrder.id}`}>
                  <Button variant="primary" size="sm">
                    <Timer className="h-3.5 w-3.5" />
                    <span>Abrir Cronómetro no Time Book</span>
                  </Button>
                </Link>
              </div>

              {panelSummary.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  {panelSummary.map((panel) => (
                    <Link
                      key={panel.panelCode}
                      href={`/time-book?workOrderId=${workOrder.id}&panel=${panel.panelCode}`}
                      className="p-3 rounded-lg bg-[#0b0d0e] border border-white/[0.06] hover:border-[#d3a548]/40 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-[#f1ede5] block truncate">
                          {panelLabel(panel.panelCode)}
                        </span>
                        <span className="text-[11px] text-[#8a9092]">
                          {panel.lastTechnicianName ?? "Equipa"}
                        </span>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-mono font-bold text-[#f7d46d] block">
                          {panel.hasRunningTimer
                            ? "A contar..."
                            : formatDurationMinutes(panel.totalMinutes)}
                        </span>
                        <span className="text-[10px] text-[#8a9092]">
                          {panel.status === "completed" ? "Concluída" : "Em curso"}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#8a9092] italic">
                  Ainda sem peças cronometradas no Time Book para esta obra. Clica em &ldquo;Abrir Cronómetro no Time Book&rdquo; para começar.
                </p>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            <TimesheetTracker
              timeEntries={timeEntries}
              estimatedHours={workOrder.estimatedHours}
              currentUserName={currentUserName}
              disabled={pending}
              onAddTimeEntry={handleAddTimeEntry}
            />
          </div>
        </div>
      )}

      {/* TAB 4: MATERIAIS & FORNECEDORES */}
      {activeTab === "materiais" && (
        <div className="flex flex-col gap-5">
          <div className="p-5 rounded-xl bg-[#101314] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-col gap-1 text-xs">
              <span className="text-sm font-bold text-[#f1ede5]">
                Tipo de Material & Fornecedores da Obra
              </span>
              <span className="text-[#a9adae]">
                Categoria:{" "}
                <strong className="text-[#f1ede5]">
                  {materialCategoryLabel ?? "Não definida"}
                </strong>{" "}
                · Fornecedor(es):{" "}
                <strong className="text-[#f7d46d]">
                  {distinctSuppliersFromUsage.length > 0
                    ? distinctSuppliersFromUsage.join(", ")
                    : "Não definido"}
                </strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link href="/stock?tab=orders">
                <Button variant="outline" size="sm">
                  <ShoppingCart className="h-3.5 w-3.5 text-[#d3a548]" />
                  <span>Pedir a Fornecedor</span>
                </Button>
              </Link>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => openMaterialCutModal()}
              >
                <Scissors className="h-3.5 w-3.5" />
                <span>Registar Corte (m)</span>
              </Button>
            </div>
          </div>

          {usages.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {usages.map((mu) => (
                <div key={mu.id} className="flex flex-col gap-1">
                  {mu.supplierName && (
                    <span className="text-[11px] text-[#a9adae] px-1">
                      Fornecedor:{" "}
                      <strong className="text-[#f7d46d]">{mu.supplierName}</strong>
                    </span>
                  )}
                  <MaterialUsageWidget
                    materialUsage={mu}
                    onRegisterCut={(matId) => openMaterialCutModal(matId)}
                  />
                </div>
              ))}
            </div>
          ) : (
            <div className="p-10 rounded-xl bg-[#101314] border border-dashed border-white/[0.08] text-center flex flex-col items-center gap-2">
              <Scissors className="h-6 w-6 text-[#5a6062]" />
              <span className="text-sm font-semibold text-[#f1ede5]">
                Sem cortes de película registados nesta obra
              </span>
              <span className="text-xs text-[#8a9092]">
                Regista o material e lote aplicado para descontar automaticamente do stock e ligar ao fornecedor.
              </span>
            </div>
          )}
        </div>
      )}

      {/* Modal Editar Ficha */}
      {showEditModal && (
        <EditWorkOrderModal
          workOrder={workOrder}
          technicians={technicians}
          showFinancials={showFinancials}
          pending={pending}
          onClose={() => setShowEditModal(false)}
          onSave={handleSaveEdit}
        />
      )}

      {/* Modal Eliminar Obra */}
      {showDeleteModal && (
        <DeleteWorkOrderModal
          workOrder={workOrder}
          pending={pending}
          onClose={() => setShowDeleteModal(false)}
          onConfirm={handleConfirmDelete}
        />
      )}

      {/* Modal de registo de corte/consumo de película na Ordem de Trabalho */}
      {showCutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-xl bg-[#101314] border border-white/15 p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
              <h2 className="text-base font-bold text-[#f1ede5]">
                Registar Consumo / Corte na Obra ({workOrder.workOrderNumber})
              </h2>
              <button
                type="button"
                onClick={() => setShowCutModal(false)}
                className="text-[#8a9092] hover:text-[#f1ede5] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleRegisterWorkOrderCut}
              className="flex flex-col gap-3 mt-4 text-xs"
            >
              <label className="flex flex-col gap-1">
                <span className="text-[#a9adae]">Película / Material</span>
                <select
                  value={cutForm.materialId}
                  onChange={(e) =>
                    setCutForm({ ...cutForm, materialId: e.target.value })
                  }
                  className="h-9 px-3 rounded-md bg-[#0c0f10] border border-white/10 text-[#f1ede5]"
                  required
                >
                  {stockMaterials.length > 0 ? (
                    stockMaterials.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.brand} {m.name} ({m.currentStockMeters} m disp.)
                      </option>
                    ))
                  ) : (
                    usages.map((u) => (
                      <option key={u.id} value={u.materialId}>
                        {u.materialName} ({u.batchNumber})
                      </option>
                    ))
                  )}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-[#a9adae]">Metros Cortados (m)</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={cutForm.metersCut}
                    onChange={(e) =>
                      setCutForm({ ...cutForm, metersCut: e.target.value })
                    }
                    className="h-9 px-3 rounded-md bg-[#0c0f10] border border-white/10 text-[#f1ede5]"
                    required
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[#a9adae]">Metros Orçamentados (m)</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={cutForm.estimatedMeters}
                    onChange={(e) =>
                      setCutForm({ ...cutForm, estimatedMeters: e.target.value })
                    }
                    className="h-9 px-3 rounded-md bg-[#0c0f10] border border-white/10 text-[#f1ede5]"
                    required
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-[#a9adae]">Peças Aplicadas / Notas</span>
                <input
                  type="text"
                  value={cutForm.notes}
                  onChange={(e) =>
                    setCutForm({ ...cutForm, notes: e.target.value })
                  }
                  placeholder="Ex: Frente Integral (Capot + Para-choques)"
                  className="h-9 px-3 rounded-md bg-[#0c0f10] border border-white/10 text-[#f1ede5]"
                />
              </label>

              <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={cutForm.saveRemnant}
                  onChange={(e) =>
                    setCutForm({ ...cutForm, saveRemnant: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#d3a548]"
                />
                <span className="font-semibold text-[#f7d46d]">
                  Guardar sobra aproveitável como Retalho
                </span>
              </label>

              {cutForm.saveRemnant && (
                <div className="flex flex-col gap-2 p-3 rounded-md bg-[#15191a] border border-[#d3a548]/30">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="text-[#a9adae]">Largura (cm)</span>
                      <input
                        type="number"
                        min="5"
                        value={cutForm.remnantWidthCm}
                        onChange={(e) =>
                          setCutForm({
                            ...cutForm,
                            remnantWidthCm: e.target.value,
                          })
                        }
                        className="h-8 px-2 rounded bg-[#0c0f10] border border-white/10 text-[#f1ede5]"
                        required
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[#a9adae]">Comprimento (cm)</span>
                      <input
                        type="number"
                        min="5"
                        value={cutForm.remnantLengthCm}
                        onChange={(e) =>
                          setCutForm({
                            ...cutForm,
                            remnantLengthCm: e.target.value,
                          })
                        }
                        className="h-8 px-2 rounded bg-[#0c0f10] border border-white/10 text-[#f1ede5]"
                        required
                      />
                    </label>
                  </div>
                  <span className="text-[11px] text-[#a9adae]">
                    Área da sobra:{" "}
                    <strong className="text-[#f7d46d]">
                      {calculateRemnantAreaM2(
                        Number(cutForm.remnantWidthCm),
                        Number(cutForm.remnantLengthCm)
                      )}{" "}
                      m²
                    </strong>
                  </span>
                  <input
                    type="text"
                    value={cutForm.remnantLocation}
                    onChange={(e) =>
                      setCutForm({
                        ...cutForm,
                        remnantLocation: e.target.value,
                      })
                    }
                    placeholder="Estante A · Tubo 2"
                    className="h-8 px-2 rounded bg-[#0c0f10] border border-white/10 text-[#f1ede5]"
                    required
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-white/[0.08]">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowCutModal(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={pending}>
                  Confirmar Consumo
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
