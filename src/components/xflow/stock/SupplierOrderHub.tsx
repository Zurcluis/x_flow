"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  Mail,
  MessageSquare,
  PackageCheck,
  Plus,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/formatting";
import type { Material, PurchaseOrder } from "@/domains/materials/types";
import { isCriticalStock } from "@/domains/materials/stock";
import {
  buildMultiItemSupplierMessage,
  resolveSupplierDirectory,
  type SupplierDirectoryEntry,
} from "@/domains/materials/suppliers";

const CONTACTS_STORAGE_KEY = "xflow.supplierContacts.v1";

interface SavedSupplierContact {
  phone?: string;
  email?: string;
}

export interface OrderDraftLine {
  key: string;
  materialId?: string;
  materialName: string;
  quantityRolls: string;
  metersPerRoll: string;
  estimatedCost: string;
}

export interface SupplierBatchSubmitPayload {
  supplierName: string;
  supplierPhone?: string;
  supplierEmail?: string;
  notes?: string;
  channel: "draft" | "whatsapp" | "email";
  lines: Array<{
    materialId?: string;
    materialName: string;
    quantityRolls: number;
    metersPerRoll: number;
    estimatedCost?: number;
  }>;
}

interface SupplierOrderHubProps {
  materials: Material[];
  purchaseOrders: PurchaseOrder[];
  canManage: boolean;
  pending: boolean;
  externalPreselect?: {
    supplierName: string;
    material?: Material;
    nonce: number;
  } | null;
  onSubmitBatch: (payload: SupplierBatchSubmitPayload) => Promise<void>;
  onSendChannel: (order: PurchaseOrder, channel: "whatsapp" | "email") => void;
  onReceiveOrder: (order: PurchaseOrder) => void;
  onCancelOrder: (order: PurchaseOrder) => Promise<void>;
}

function readStoredContacts(): Record<string, SavedSupplierContact> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(CONTACTS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, SavedSupplierContact>) : {};
  } catch {
    return {};
  }
}

function writeStoredContact(supplierName: string, contact: SavedSupplierContact): void {
  if (typeof window === "undefined") return;
  try {
    const current = readStoredContacts();
    current[supplierName.trim().toLowerCase()] = contact;
    window.localStorage.setItem(CONTACTS_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // ignore storage quota errors
  }
}

function makeEmptyLine(
  supplier: SupplierDirectoryEntry | undefined,
  material?: Material
): OrderDraftLine {
  const defaultMeters = supplier?.defaultRollMeters ?? 15;
  const estCost =
    material && material.costPerMeter > 0
      ? String(Math.round(material.costPerMeter * defaultMeters * 100) / 100)
      : "";
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    materialId: material?.id,
    materialName: material
      ? `${material.brand} ${material.name}`.trim()
      : supplier?.quickProducts[0] ?? "",
    quantityRolls: "1",
    metersPerRoll: String(defaultMeters),
    estimatedCost: estCost,
  };
}

export function SupplierOrderHub({
  materials,
  purchaseOrders,
  canManage,
  pending,
  externalPreselect,
  onSubmitBatch,
  onSendChannel,
  onReceiveOrder,
  onCancelOrder,
}: SupplierOrderHubProps) {
  const directory = useMemo(
    () => resolveSupplierDirectory(materials, purchaseOrders),
    [materials, purchaseOrders]
  );

  const [composerOpen, setComposerOpen] = useState(false);
  const [selectedSupplierName, setSelectedSupplierName] = useState<string>(
    directory[0]?.name ?? "Carlike"
  );
  const [customSupplierMode, setCustomSupplierMode] = useState(false);
  const [supplierPhone, setSupplierPhone] = useState("");
  const [supplierEmail, setSupplierEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<OrderDraftLine[]>([]);

  const [supplierFilter, setSupplierFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "received">("all");
  const [cancelConfirmId, setCancelConfirmId] = useState<string | null>(null);
  const [lastPreselectNonce, setLastPreselectNonce] = useState<number | null>(null);

  const activeSupplier = useMemo(
    () =>
      directory.find(
        (d) => d.name.toLowerCase() === selectedSupplierName.trim().toLowerCase()
      ),
    [directory, selectedSupplierName]
  );

  const hydrateContactsForSupplier = (name: string, entry?: SupplierDirectoryEntry) => {
    const stored = readStoredContacts()[name.trim().toLowerCase()];
    setSupplierPhone(stored?.phone ?? entry?.lastPhone ?? "");
    setSupplierEmail(stored?.email ?? entry?.lastEmail ?? "");
  };

  const openComposerForSupplier = (
    supplierName: string,
    preselectedMaterial?: Material
  ) => {
    const entry = directory.find(
      (d) => d.name.toLowerCase() === supplierName.trim().toLowerCase()
    );
    setSelectedSupplierName(entry?.name ?? supplierName);
    setCustomSupplierMode(!entry);
    hydrateContactsForSupplier(entry?.name ?? supplierName, entry);
    setNotes("");
    const firstMaterial = preselectedMaterial ?? entry?.materials[0];
    setLines([makeEmptyLine(entry, firstMaterial)]);
    setComposerOpen(true);
  };

  if (externalPreselect && externalPreselect.nonce !== lastPreselectNonce) {
    setLastPreselectNonce(externalPreselect.nonce);
    openComposerForSupplier(externalPreselect.supplierName, externalPreselect.material);
  }

  const handleSelectSupplierTab = (entry: SupplierDirectoryEntry) => {
    setSelectedSupplierName(entry.name);
    setCustomSupplierMode(false);
    hydrateContactsForSupplier(entry.name, entry);
    setLines((prev) => {
      const hasContent = prev.some((l) => l.materialName.trim().length > 0);
      if (!hasContent) {
        return [makeEmptyLine(entry, entry.materials[0])];
      }
      return prev;
    });
  };

  const handleAddQuickLine = (materialName: string, material?: Material) => {
    const defaultMeters = activeSupplier?.defaultRollMeters ?? 15;
    const estCost =
      material && material.costPerMeter > 0
        ? String(Math.round(material.costPerMeter * defaultMeters * 100) / 100)
        : "";
    setLines((prev) => {
      // Replace single blank line if present
      if (prev.length === 1 && !prev[0].materialName.trim()) {
        return [
          {
            ...prev[0],
            materialId: material?.id,
            materialName,
            metersPerRoll: String(defaultMeters),
            estimatedCost: estCost,
          },
        ];
      }
      return [
        ...prev,
        {
          key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          materialId: material?.id,
          materialName,
          quantityRolls: "1",
          metersPerRoll: String(defaultMeters),
          estimatedCost: estCost,
        },
      ];
    });
  };

  const handleUpdateLine = (
    key: string,
    patch: Partial<OrderDraftLine>
  ) => {
    setLines((prev) =>
      prev.map((line) => (line.key === key ? { ...line, ...patch } : line))
    );
  };

  const handleRemoveLine = (key: string) => {
    setLines((prev) => (prev.length <= 1 ? prev : prev.filter((l) => l.key !== key)));
  };

  const validLines = useMemo(
    () =>
      lines.filter(
        (l) =>
          l.materialName.trim().length > 0 &&
          Number(l.quantityRolls) > 0 &&
          Number(l.metersPerRoll) > 0
      ),
    [lines]
  );

  const totalRolls = validLines.reduce(
    (acc, l) => acc + Math.max(1, Math.round(Number(l.quantityRolls) || 0)),
    0
  );
  const totalMeters = validLines.reduce(
    (acc, l) =>
      acc +
      Math.max(1, Math.round(Number(l.quantityRolls) || 0)) *
        (Number(l.metersPerRoll) || 0),
    0
  );
  const totalEstimatedCost = validLines.reduce(
    (acc, l) => acc + (Number(l.estimatedCost) > 0 ? Number(l.estimatedCost) : 0),
    0
  );

  const handleSubmit = async (channel: "draft" | "whatsapp" | "email") => {
    if (pending || validLines.length === 0 || !selectedSupplierName.trim()) return;
    writeStoredContact(selectedSupplierName, {
      phone: supplierPhone.trim() || undefined,
      email: supplierEmail.trim() || undefined,
    });
    await onSubmitBatch({
      supplierName: selectedSupplierName.trim(),
      supplierPhone: supplierPhone.trim() || undefined,
      supplierEmail: supplierEmail.trim() || undefined,
      notes: notes.trim() || undefined,
      channel,
      lines: validLines.map((l) => ({
        materialId: l.materialId,
        materialName: l.materialName.trim(),
        quantityRolls: Math.max(1, Math.round(Number(l.quantityRolls) || 1)),
        metersPerRoll: Math.round((Number(l.metersPerRoll) || 15) * 100) / 100,
        estimatedCost:
          l.estimatedCost.trim() && Number(l.estimatedCost) >= 0
            ? Math.round(Number(l.estimatedCost) * 100) / 100
            : undefined,
      })),
    });
    setComposerOpen(false);
  };

  const filteredOrders = useMemo(() => {
    return purchaseOrders.filter((order) => {
      if (supplierFilter !== "all") {
        const normOrder = order.supplierName.trim().toLowerCase();
        const normFilter = supplierFilter.trim().toLowerCase();
        if (!normOrder.includes(normFilter) && normOrder !== normFilter) {
          return false;
        }
      }
      if (statusFilter === "open") {
        return order.status === "draft" || order.status === "sent";
      }
      if (statusFilter === "received") {
        return order.status === "received";
      }
      return true;
    });
  }, [purchaseOrders, supplierFilter, statusFilter]);

  const previewMessage = useMemo(() => {
    if (validLines.length === 0) return null;
    return buildMultiItemSupplierMessage(
      selectedSupplierName || "Fornecedor",
      validLines.map((l, idx) => ({
        orderNumber: `PO-${idx + 1}`,
        materialName: l.materialName.trim(),
        quantityRolls: Math.max(1, Math.round(Number(l.quantityRolls) || 1)),
        metersPerRoll: Number(l.metersPerRoll) || 15,
      })),
      notes
    );
  }, [selectedSupplierName, validLines, notes]);

  return (
    <div className="flex flex-col gap-5">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg bg-[#101314] border border-white/[0.08]">
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-bold text-[#f1ede5]">
            Central de Pedidos por Fornecedor
          </span>
          <span className="text-xs text-[#a9adae]">
            Seleciona o fornecedor (Carlike, Tech PPF, Spandex / Oracal, Sign Film / 3M) e
            envia pedidos com um ou vários rolos por WhatsApp ou Email.
          </span>
        </div>
        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={() => openComposerForSupplier(directory[0]?.name ?? "Carlike")}
        >
          <ShoppingCart className="h-4 w-4" />
          <span>Novo Pedido Multi-Itens</span>
        </Button>
      </div>

      {/* Supplier Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {directory.map((sup) => (
          <div
            key={sup.id}
            className={`flex flex-col justify-between gap-3 p-4 rounded-lg border transition-colors ${
              sup.criticalCount > 0
                ? "bg-[#191510] border-[#d3a548]/35"
                : "bg-[#101314] border-white/[0.08]"
            }`}
          >
            <div className="flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-[#d3a548] shrink-0" />
                  <h3 className="text-sm font-bold text-[#f1ede5]">{sup.name}</h3>
                </div>
                <Badge variant={sup.isCore ? "in_progress" : "outline"} className="text-[10px]">
                  {sup.specialty}
                </Badge>
              </div>

              <p className="text-xs text-[#a9adae] leading-relaxed">{sup.description}</p>

              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#8a9092] pt-1">
                <span>{sup.materials.length} ref. catálogo</span>
                <span>·</span>
                <span>Rolo padrão {sup.defaultRollMeters} m</span>
                {sup.openOrdersCount > 0 && (
                  <>
                    <span>·</span>
                    <span className="text-[#f7d46d] font-medium">
                      {sup.openOrdersCount} em aberto
                    </span>
                  </>
                )}
              </div>

              {sup.criticalCount > 0 && (
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#f7d46d] bg-[#d3a548]/10 border border-[#d3a548]/25 rounded px-2 py-1">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>{sup.criticalCount} material(is) em stock crítico</span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-white/[0.06]">
              <Button
                type="button"
                variant="primary"
                size="sm"
                className="flex-1"
                onClick={() => openComposerForSupplier(sup.name)}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Pedir a {sup.name}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setSupplierFilter((prev) =>
                    prev.toLowerCase() === sup.name.toLowerCase() ? "all" : sup.name
                  )
                }
                title="Filtrar histórico deste fornecedor"
              >
                <span>Ver ({purchaseOrders.filter((o) => o.supplierName.toLowerCase().includes(sup.name.toLowerCase())).length})</span>
              </Button>
            </div>
          </div>
        ))}
      </div>

      {/* Multi-Item Order Composer Modal */}
      {composerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Criar pedido ao fornecedor"
        >
          <div className="w-full max-w-3xl rounded-xl bg-[#101314] border border-white/15 p-5 sm:p-6 shadow-2xl my-auto flex flex-col gap-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
              <div>
                <h2 className="text-base font-bold text-[#f1ede5]">
                  Novo Pedido ao Fornecedor
                </h2>
                <p className="text-xs text-[#a9adae]">
                  Adiciona vários rolos ou referências para enviar num único pedido.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                aria-label="Fechar"
                className="text-[#8a9092] hover:text-[#f1ede5] cursor-pointer p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Supplier Selector Pills */}
            <div className="flex flex-col gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#a9adae]">
                1. Escolher Fornecedor
              </span>
              <div className="flex flex-wrap gap-2">
                {directory.map((entry) => {
                  const isSelected =
                    !customSupplierMode &&
                    entry.name.toLowerCase() === selectedSupplierName.toLowerCase();
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => handleSelectSupplierTab(entry)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-[#1f1b14] text-[#f7d46d] border-[#d3a548]"
                          : "bg-[#0b0d0e] text-[#a9adae] border-white/10 hover:text-[#f1ede5]"
                      }`}
                    >
                      {entry.name}
                      <span className="ml-1.5 text-[10px] opacity-75">
                        ({entry.specialty})
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setCustomSupplierMode(true);
                    setSelectedSupplierName("");
                    setSupplierPhone("");
                    setSupplierEmail("");
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                    customSupplierMode
                      ? "bg-[#1f1b14] text-[#f7d46d] border-[#d3a548]"
                      : "bg-[#0b0d0e] text-[#a9adae] border-white/10 hover:text-[#f1ede5]"
                  }`}
                >
                  + Outro Fornecedor
                </button>
              </div>
            </div>

            {/* Supplier Name & Contacts */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <label className="flex flex-col gap-1">
                <span className="text-[#a9adae]">Nome do Fornecedor</span>
                <input
                  type="text"
                  value={selectedSupplierName}
                  onChange={(e) => setSelectedSupplierName(e.target.value)}
                  placeholder="Ex: Spandex"
                  className="h-9 px-3 rounded-md bg-[#0c0f10] border border-white/10 text-[#f1ede5]"
                  required
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[#a9adae]">WhatsApp (guardado auto.)</span>
                <input
                  type="text"
                  value={supplierPhone}
                  onChange={(e) => setSupplierPhone(e.target.value)}
                  placeholder="351910000000"
                  className="h-9 px-3 rounded-md bg-[#0c0f10] border border-white/10 text-[#f1ede5]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[#a9adae]">Email (guardado auto.)</span>
                <input
                  type="email"
                  value={supplierEmail}
                  onChange={(e) => setSupplierEmail(e.target.value)}
                  placeholder="encomendas@fornecedor.pt"
                  className="h-9 px-3 rounded-md bg-[#0c0f10] border border-white/10 text-[#f1ede5]"
                />
              </label>
            </div>

            {/* Quick-Add Suggestions from Catalog & Preset */}
            {activeSupplier &&
              (activeSupplier.materials.length > 0 ||
                activeSupplier.quickProducts.length > 0) && (
                <div className="flex flex-col gap-2 p-3 rounded-lg bg-[#0b0d0e] border border-white/[0.06]">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#a9adae]">
                    2. Atalhos Rápidos ({activeSupplier.name})
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {activeSupplier.materials.map((mat) => {
                      const critical = isCriticalStock(mat.status);
                      return (
                        <button
                          key={mat.id}
                          type="button"
                          onClick={() =>
                            handleAddQuickLine(`${mat.brand} ${mat.name}`.trim(), mat)
                          }
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium border cursor-pointer transition-colors ${
                            critical
                              ? "bg-[#f05a50]/10 border-[#f05a50]/40 text-[#f8a19b] hover:bg-[#f05a50]/20"
                              : "bg-[#141718] border-white/10 text-[#f1ede5] hover:border-[#d3a548]/50"
                          }`}
                        >
                          <Plus className="h-3 w-3" />
                          <span>
                            {mat.brand} {mat.name} ({mat.currentStockMeters} m)
                          </span>
                        </button>
                      );
                    })}
                    {activeSupplier.quickProducts.map((label) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => handleAddQuickLine(label)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium bg-[#141718] border border-[#d3a548]/25 text-[#f7d46d] hover:border-[#d3a548] cursor-pointer transition-colors"
                      >
                        <Plus className="h-3 w-3" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

            {/* Order Lines */}
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#a9adae]">
                  3. Linhas do Pedido ({lines.length})
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setLines((prev) => [...prev, makeEmptyLine(activeSupplier)])}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Adicionar Linha</span>
                </Button>
              </div>

              <div className="flex flex-col gap-2">
                {lines.map((line, index) => (
                  <div
                    key={line.key}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end p-3 rounded-lg bg-[#0b0d0e] border border-white/[0.08] text-xs"
                  >
                    <label className="sm:col-span-5 flex flex-col gap-1">
                      <span className="text-[11px] text-[#8a9092]">
                        Material / Referência #{index + 1}
                      </span>
                      <input
                        type="text"
                        value={line.materialName}
                        onChange={(e) =>
                          handleUpdateLine(line.key, {
                            materialName: e.target.value,
                            materialId: undefined,
                          })
                        }
                        placeholder="Ex: Oracal 970RA Preto Brilhante"
                        className="h-9 px-2.5 rounded bg-[#101314] border border-white/10 text-[#f1ede5]"
                        required
                      />
                    </label>
                    <label className="sm:col-span-2 flex flex-col gap-1">
                      <span className="text-[11px] text-[#8a9092]">Rolos</span>
                      <input
                        type="number"
                        min="1"
                        value={line.quantityRolls}
                        onChange={(e) =>
                          handleUpdateLine(line.key, { quantityRolls: e.target.value })
                        }
                        className="h-9 px-2.5 rounded bg-[#101314] border border-white/10 text-[#f1ede5]"
                        required
                      />
                    </label>
                    <label className="sm:col-span-2 flex flex-col gap-1">
                      <span className="text-[11px] text-[#8a9092]">Metros/Rolo</span>
                      <input
                        type="number"
                        min="1"
                        step="0.5"
                        value={line.metersPerRoll}
                        onChange={(e) =>
                          handleUpdateLine(line.key, { metersPerRoll: e.target.value })
                        }
                        className="h-9 px-2.5 rounded bg-[#101314] border border-white/10 text-[#f1ede5]"
                        required
                      />
                    </label>
                    <label className="sm:col-span-2 flex flex-col gap-1">
                      <span className="text-[11px] text-[#8a9092]">Custo Est. (€)</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={line.estimatedCost}
                        onChange={(e) =>
                          handleUpdateLine(line.key, { estimatedCost: e.target.value })
                        }
                        placeholder="Opcional"
                        className="h-9 px-2.5 rounded bg-[#101314] border border-white/10 text-[#f1ede5]"
                      />
                    </label>
                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleRemoveLine(line.key)}
                        disabled={lines.length <= 1}
                        aria-label="Remover linha"
                        className="h-9 w-9 flex items-center justify-center rounded border border-white/10 text-[#8a9092] hover:text-[#f8a19b] hover:border-[#f05a50]/40 disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <label className="flex flex-col gap-1 text-xs">
              <span className="text-[#a9adae]">Observações (aplicadas ao pedido)</span>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex: Entrega urgente em Barcelos para obra Porsche 911"
                className="h-9 px-3 rounded-md bg-[#0c0f10] border border-white/10 text-[#f1ede5]"
              />
            </label>

            {/* Summary & Preview */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-[#151819] border border-white/[0.08] text-xs">
              <div className="flex flex-wrap items-center gap-3 text-[#a9adae]">
                <span>
                  Referências: <strong className="text-[#f1ede5]">{validLines.length}</strong>
                </span>
                <span>·</span>
                <span>
                  Total Rolos: <strong className="text-[#f1ede5]">{totalRolls}</strong>
                </span>
                <span>·</span>
                <span>
                  Total Metros:{" "}
                  <strong className="text-[#f7d46d]">{Math.round(totalMeters * 100) / 100} m</strong>
                </span>
                {totalEstimatedCost > 0 && (
                  <>
                    <span>·</span>
                    <span>
                      Custo Est.:{" "}
                      <strong className="text-[#f7d46d]">
                        {formatCurrency(totalEstimatedCost)}
                      </strong>
                    </span>
                  </>
                )}
              </div>
              {previewMessage && (
                <span className="text-[11px] text-[#8a9092] truncate max-w-xs">
                  Assunto: {previewMessage.emailSubject}
                </span>
              )}
            </div>

            {/* Submit Actions */}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-white/[0.08]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setComposerOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={pending || validLines.length === 0 || !selectedSupplierName.trim()}
                onClick={() => handleSubmit("draft")}
              >
                <span>Guardar Rascunho</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={pending || validLines.length === 0 || !selectedSupplierName.trim()}
                onClick={() => handleSubmit("email")}
              >
                <Mail className="h-3.5 w-3.5 text-[#d3a548]" />
                <span>Criar e Enviar Email</span>
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={pending || validLines.length === 0 || !selectedSupplierName.trim()}
                onClick={() => handleSubmit("whatsapp")}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Criar e Enviar WhatsApp</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* History Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSupplierFilter("all")}
            className={`px-3 py-1 rounded text-xs font-medium border cursor-pointer ${
              supplierFilter === "all"
                ? "bg-[#1f1b14] text-[#f7d46d] border-[#d3a548]/50"
                : "bg-[#101314] text-[#a9adae] border-white/[0.08] hover:text-[#f1ede5]"
            }`}
          >
            Todos os Fornecedores ({purchaseOrders.length})
          </button>
          {directory.map((sup) => {
            const count = purchaseOrders.filter((o) =>
              o.supplierName.toLowerCase().includes(sup.name.toLowerCase())
            ).length;
            const active = supplierFilter.toLowerCase() === sup.name.toLowerCase();
            return (
              <button
                key={sup.id}
                type="button"
                onClick={() => setSupplierFilter(sup.name)}
                className={`px-3 py-1 rounded text-xs font-medium border cursor-pointer ${
                  active
                    ? "bg-[#1f1b14] text-[#f7d46d] border-[#d3a548]/50"
                    : "bg-[#101314] text-[#a9adae] border-white/[0.08] hover:text-[#f1ede5]"
                }`}
              >
                {sup.name} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-md bg-[#101314] border border-white/[0.08] self-start">
          {(
            [
              { key: "all", label: "Todas" },
              { key: "open", label: "Em Aberto" },
              { key: "received", label: "Recebidas" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-2.5 py-1 rounded-sm text-xs font-medium cursor-pointer ${
                statusFilter === tab.key
                  ? "bg-[#1f1b14] text-[#f7d46d]"
                  : "text-[#a9adae] hover:text-[#f1ede5]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Orders List */}
      {filteredOrders.length > 0 ? (
        <div className="flex flex-col gap-3">
          {filteredOrders.map((order) => {
            const isReceived = order.status === "received";
            const isSent = order.status === "sent";
            const isCancelled = order.status === "cancelled";
            return (
              <div
                key={order.id}
                className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5 rounded-lg bg-[#101314] border border-white/[0.08]"
              >
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono font-bold text-sm text-[#f7d46d]">
                      {order.orderNumber}
                    </span>
                    <span className="font-bold text-sm text-[#f1ede5]">
                      {order.materialName}
                    </span>
                    <Badge
                      variant={
                        isReceived
                          ? "success"
                          : isSent
                            ? "in_progress"
                            : isCancelled
                              ? "danger"
                              : "outline"
                      }
                    >
                      {isReceived
                        ? "Recebida em Stock"
                        : isSent
                          ? `Enviada (${order.sentVia === "whatsapp" ? "WhatsApp" : "Email"})`
                          : isCancelled
                            ? "Cancelada"
                            : "Rascunho"}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#a9adae]">
                    <span>
                      Fornecedor:{" "}
                      <strong className="text-[#f1ede5]">{order.supplierName}</strong>
                    </span>
                    <span>·</span>
                    <span>
                      Quantidade:{" "}
                      <strong className="text-[#f1ede5]">
                        {order.quantityRolls} rolo(s) × {order.metersPerRoll} m (
                        {order.totalMeters} m)
                      </strong>
                    </span>
                    {order.estimatedCost !== undefined && (
                      <>
                        <span>·</span>
                        <span>
                          Custo est.:{" "}
                          <strong className="text-[#f7d46d]">
                            {formatCurrency(order.estimatedCost)}
                          </strong>
                        </span>
                      </>
                    )}
                  </div>
                  {order.notes && (
                    <span className="text-xs text-[#8a9092]">{order.notes}</span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={pending}
                    onClick={() => onSendChannel(order, "whatsapp")}
                  >
                    <MessageSquare className="h-3.5 w-3.5 text-[#68a46b]" />
                    <span>Enviar WhatsApp</span>
                  </Button>

                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={pending}
                    onClick={() => onSendChannel(order, "email")}
                  >
                    <Mail className="h-3.5 w-3.5 text-[#d3a548]" />
                    <span>Enviar Email</span>
                  </Button>

                  {!isReceived && !isCancelled && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={pending}
                      onClick={() => onReceiveOrder(order)}
                    >
                      <PackageCheck className="h-3.5 w-3.5" />
                      <span>Receber Rolo em Stock</span>
                    </Button>
                  )}

                  {canManage &&
                    (order.status === "draft" || order.status === "sent") &&
                    (cancelConfirmId === order.id ? (
                      <>
                        <span className="text-[11px] text-[#f8a19b]">
                          Cancelar encomenda?
                        </span>
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          disabled={pending}
                          onClick={async () => {
                            await onCancelOrder(order);
                            setCancelConfirmId(null);
                          }}
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Confirmar</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setCancelConfirmId(null)}
                        >
                          Não
                        </Button>
                      </>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={pending}
                        onClick={() => setCancelConfirmId(order.id)}
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Cancelar</span>
                      </Button>
                    ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-white/[0.08] bg-[#101314]/50 px-6 py-12 text-center">
          <ShoppingCart className="h-6 w-6 text-[#5a6062]" />
          <span className="text-sm font-semibold text-[#f1ede5]">
            Sem encomendas para este filtro
          </span>
          <span className="text-xs text-[#8a9092]">
            Clica num dos fornecedores acima para criar um pedido rápido de rolos.
          </span>
        </div>
      )}
    </div>
  );
}
