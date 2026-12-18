"use client";

import React, { useState } from "react";
import { AlertTriangle, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { WorkOrder } from "@/domains/checkins/types";
import type { TechnicianOption } from "@/server/calendar";
import type { UpdateWorkOrderInput } from "@/server/production";
import {
  WORK_ORDER_MATERIAL_CATEGORIES,
} from "@/domains/production/dossier";
import { CORE_SUPPLIERS } from "@/domains/materials/suppliers";

const STATUS_OPTIONS: Array<{ value: WorkOrder["status"]; label: string }> = [
  { value: "draft", label: "Rascunho" },
  { value: "in_progress", label: "Em Curso" },
  { value: "waiting_parts", label: "A aguardar peças" },
  { value: "quality_control", label: "Controlo de Qualidade" },
  { value: "completed", label: "Concluído" },
];

interface EditWorkOrderModalProps {
  workOrder: WorkOrder;
  technicians: TechnicianOption[];
  showFinancials: boolean;
  pending: boolean;
  onClose: () => void;
  onSave: (input: UpdateWorkOrderInput) => Promise<void>;
}

export function EditWorkOrderModal({
  workOrder,
  technicians,
  showFinancials,
  pending,
  onClose,
  onSave,
}: EditWorkOrderModalProps) {
  const [serviceTitle, setServiceTitle] = useState(workOrder.serviceTitle);
  const [status, setStatus] = useState<WorkOrder["status"]>(workOrder.status);
  const [primaryTechnicianId, setPrimaryTechnicianId] = useState(
    workOrder.primaryTechnicianId ?? ""
  );
  const [estimatedHours, setEstimatedHours] = useState(
    String(workOrder.estimatedHours ?? 0)
  );
  const [materialCategory, setMaterialCategory] = useState<string>(
    workOrder.materialCategory ?? ""
  );
  const [supplierName, setSupplierName] = useState(workOrder.supplierName ?? "");
  const [workDoneSummary, setWorkDoneSummary] = useState(
    workOrder.workDoneSummary ?? ""
  );
  const [internalNotes, setInternalNotes] = useState(workOrder.internalNotes ?? "");
  const [agreedPrice, setAgreedPrice] = useState(
    workOrder.agreedPriceWithVat !== undefined
      ? String(workOrder.agreedPriceWithVat)
      : ""
  );
  const [estimatedCost, setEstimatedCost] = useState(
    workOrder.estimatedCostManual !== undefined
      ? String(workOrder.estimatedCostManual)
      : ""
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pending || !serviceTitle.trim()) return;

    const payload: UpdateWorkOrderInput = {
      serviceTitle: serviceTitle.trim(),
      status,
      primaryTechnicianId: primaryTechnicianId || null,
      estimatedHours: Math.max(0, Number(estimatedHours) || 0),
      materialCategory: materialCategory
        ? (materialCategory as WorkOrder["materialCategory"])
        : null,
      supplierName: supplierName.trim() || null,
      workDoneSummary: workDoneSummary.trim() || null,
      internalNotes: internalNotes.trim() || null,
    };

    if (showFinancials) {
      payload.agreedPriceWithVat =
        agreedPrice.trim() !== "" ? Math.max(0, Number(agreedPrice) || 0) : null;
      payload.estimatedCostManual =
        estimatedCost.trim() !== "" ? Math.max(0, Number(estimatedCost) || 0) : null;
    }

    await onSave(payload);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Editar ${workOrder.workOrderNumber}`}
    >
      <div className="w-full max-w-2xl rounded-xl bg-[#101314] border border-white/15 p-5 sm:p-6 shadow-2xl my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/[0.08]">
          <div>
            <span className="font-mono text-xs font-bold text-[#f7d46d]">
              {workOrder.workOrderNumber} · {workOrder.vehiclePlate}
            </span>
            <h2 className="text-base font-bold text-[#f1ede5] mt-0.5">
              Editar Ficha da Obra — {workOrder.vehicleModel}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-1 text-[#8a9092] hover:text-[#f1ede5] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4 mt-4 text-xs">
          {/* Identificação */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 sm:col-span-2">
              <span className="text-[#a9adae] font-medium">Trabalho / Serviço</span>
              <input
                type="text"
                value={serviceTitle}
                onChange={(e) => setServiceTitle(e.target.value)}
                required
                className="h-9 px-3 rounded-md bg-[#0c0f10] border border-white/10 text-[#f1ede5] focus:border-[#d3a548] outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[#a9adae] font-medium">Estado</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as WorkOrder["status"])}
                className="h-9 px-3 rounded-md bg-[#0c0f10] border border-white/10 text-[#f1ede5] focus:border-[#d3a548] outline-none"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[#a9adae] font-medium">Técnico Principal</span>
              <select
                value={primaryTechnicianId}
                onChange={(e) => setPrimaryTechnicianId(e.target.value)}
                className="h-9 px-3 rounded-md bg-[#0c0f10] border border-white/10 text-[#f1ede5] focus:border-[#d3a548] outline-none"
              >
                <option value="">Sem técnico atribuído</option>
                {technicians.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Material, Fornecedor & Horas */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-lg bg-[#0b0d0e] border border-white/[0.06]">
            <label className="flex flex-col gap-1">
              <span className="text-[#a9adae] font-medium">Tipo de Material</span>
              <select
                value={materialCategory}
                onChange={(e) => setMaterialCategory(e.target.value)}
                className="h-9 px-2.5 rounded-md bg-[#101314] border border-white/10 text-[#f1ede5] focus:border-[#d3a548] outline-none"
              >
                <option value="">Selecionar...</option>
                {WORK_ORDER_MATERIAL_CATEGORIES.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[#a9adae] font-medium">Fornecedor</span>
              <input
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="Ex: Carlike, Tech PPF..."
                className="h-9 px-2.5 rounded-md bg-[#101314] border border-white/10 text-[#f1ede5] focus:border-[#d3a548] outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[#a9adae] font-medium">Horas Previstas</span>
              <input
                type="number"
                min="0"
                step="0.5"
                value={estimatedHours}
                onChange={(e) => setEstimatedHours(e.target.value)}
                className="h-9 px-2.5 rounded-md bg-[#101314] border border-white/10 text-[#f1ede5] focus:border-[#d3a548] outline-none"
              />
            </label>

            <div className="sm:col-span-3 flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] text-[#8a9092] mr-1">Fornecedores rápidos:</span>
              {CORE_SUPPLIERS.map((sup) => (
                <button
                  key={sup.id}
                  type="button"
                  onClick={() => setSupplierName(sup.name)}
                  className={`px-2 py-0.5 rounded text-[11px] border cursor-pointer transition-colors ${
                    supplierName.trim().toLowerCase() === sup.name.toLowerCase()
                      ? "bg-[#1f1b14] text-[#f7d46d] border-[#d3a548]/60"
                      : "bg-[#101314] text-[#a9adae] border-white/10 hover:text-[#f1ede5]"
                  }`}
                >
                  {sup.name}
                </button>
              ))}
            </div>
          </div>

          {/* Valores (só gestão) */}
          {showFinancials && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-[#121914] border border-[#68a46b]/25">
              <label className="flex flex-col gap-1">
                <span className="text-[#8cc78f] font-medium">
                  Valor Acordado (€ c/ IVA)
                </span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={agreedPrice}
                  onChange={(e) => setAgreedPrice(e.target.value)}
                  placeholder="Usa o orçamento se vazio"
                  className="h-9 px-3 rounded-md bg-[#0c0f10] border border-white/10 text-[#f1ede5] focus:border-[#68a46b] outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[#8cc78f] font-medium">
                  Custo Estimado (€ material/extras)
                </span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={estimatedCost}
                  onChange={(e) => setEstimatedCost(e.target.value)}
                  placeholder="Opcional — calcula margem"
                  className="h-9 px-3 rounded-md bg-[#0c0f10] border border-white/10 text-[#f1ede5] focus:border-[#68a46b] outline-none"
                />
              </label>
            </div>
          )}

          {/* O que foi feito & Notas */}
          <label className="flex flex-col gap-1">
            <span className="text-[#a9adae] font-medium">
              O que foi feito (resumo técnico da obra)
            </span>
            <textarea
              rows={3}
              value={workDoneSummary}
              onChange={(e) => setWorkDoneSummary(e.target.value)}
              placeholder="Ex: PPF integral frente (capô, para-choques, guarda-lamas), óticas fumadas e Chrome Delete em Oracal 970RA preto brilhante..."
              className="p-3 rounded-md bg-[#0c0f10] border border-white/10 text-[#f1ede5] focus:border-[#d3a548] outline-none resize-y"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[#a9adae] font-medium">Notas Internas</span>
            <textarea
              rows={2}
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              placeholder="Ex: Cliente pediu para guardar vinil sobrante, entregar depois das 17h..."
              className="p-3 rounded-md bg-[#0c0f10] border border-white/10 text-[#f1ede5] focus:border-[#d3a548] outline-none resize-y"
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/[0.08]">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={pending}>
              {pending ? "A guardar..." : "Guardar Ficha"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface DeleteWorkOrderModalProps {
  workOrder: WorkOrder;
  pending: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function DeleteWorkOrderModal({
  workOrder,
  pending,
  onClose,
  onConfirm,
}: DeleteWorkOrderModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Eliminar ${workOrder.workOrderNumber}`}
    >
      <div className="w-full max-w-md rounded-xl bg-[#101314] border border-[#f05a50]/35 p-6 shadow-2xl flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-[#f05a50]/15 text-[#f05a50] shrink-0">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-bold text-[#f1ede5]">
              Eliminar {workOrder.workOrderNumber}?
            </h2>
            <p className="text-xs text-[#a9adae] leading-relaxed">
              Vais eliminar a ficha de <strong className="text-[#f1ede5]">{workOrder.vehicleModel} ({workOrder.vehiclePlate})</strong>{" "}
              e os seus registos internos (fases, checklists, horas, cortes registados, QC e comentários).
              Se já tiver faturas, entregas ou garantias emitidas, a eliminação é bloqueada automaticamente.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/[0.08]">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="danger"
            size="sm"
            disabled={pending}
            onClick={() => void onConfirm()}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{pending ? "A eliminar..." : "Eliminar Obra"}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
