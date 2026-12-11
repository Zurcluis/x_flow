"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useUrlState } from "@/lib/url-state";
import {
  Wrench,
  Search,
  CheckCircle2,
  MapPin,
  User,
  ArrowLeftRight,
  Plus,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  setToolStatusAction,
  createToolAction,
  updateToolAction,
  deleteToolAction,
} from "@/app/actions/team";
import type { ToolInput } from "@/server/team";

import { WorkshopTool } from "@/lib/demo-data/tools-team-data";

const CATEGORY_OPTIONS: { value: WorkshopTool["category"]; label: string }[] = [
  { value: "corte", label: "Corte" },
  { value: "calor", label: "Calor" },
  { value: "iluminacao", label: "Iluminação" },
  { value: "limpeza", label: "Limpeza" },
  { value: "medicao", label: "Medição" },
];

const STATUS_OPTIONS: { value: WorkshopTool["status"]; label: string }[] = [
  { value: "disponivel", label: "Disponível" },
  { value: "em_uso", label: "Em uso" },
  { value: "manutencao", label: "Manutenção" },
];

type ToolFormState = {
  name: string;
  category: WorkshopTool["category"];
  brand: string;
  model: string;
  serialNumber: string;
  location: string;
  status: WorkshopTool["status"];
  assignedTo: string;
  qrCode: string;
  lastMaintenance: string;
  nextMaintenance: string;
};

const EMPTY_FORM: ToolFormState = {
  name: "",
  category: "corte",
  brand: "",
  model: "",
  serialNumber: "",
  location: "",
  status: "disponivel",
  assignedTo: "",
  qrCode: "",
  lastMaintenance: "",
  nextMaintenance: "",
};

function formatDatePt(value: string): string {
  if (!value) return "Não definida";
  const date = new Date(`${value.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("pt-PT", {
    timeZone: "Europe/Lisbon",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function toolStatusLabel(status: WorkshopTool["status"]): string {
  if (status === "disponivel") return "Disponível";
  if (status === "em_uso") return "Em Utilização";
  return "Manutenção";
}

function toDateInput(value: string): string {
  if (!value) return "";
  return value.slice(0, 10);
}

export function ToolsView({
  initialTools,
  canManageTools,
}: {
  initialTools: WorkshopTool[];
  canManageTools: boolean;
}) {
  const router = useRouter();
  const [tools, setTools] = useState<WorkshopTool[]>(initialTools);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useUrlState<string>("category", "all");
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<
    { kind: "status" | "error"; message: string } | null
  >(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingTool, setEditingTool] = useState<WorkshopTool | null>(null);
  const [form, setForm] = useState<ToolFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const filtered = tools.filter((tool) => {
    const matchesSearch =
      tool.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      tool.brand.toLowerCase().includes(searchTerm.toLowerCase()) ||
      tool.serialNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      tool.qrCode.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory =
      selectedCategory === "all" || tool.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const availableCount = tools.filter((t) => t.status === "disponivel").length;
  const inUseCount = tools.filter((t) => t.status === "em_uso").length;

  function setField<K extends keyof ToolFormState>(
    key: K,
    value: ToolFormState[K]
  ) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function openCreate() {
    setEditingTool(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setFormOpen(true);
  }

  function openEdit(tool: WorkshopTool) {
    setEditingTool(tool);
    setForm({
      name: tool.name,
      category: tool.category,
      brand: tool.brand,
      model: tool.model,
      serialNumber: tool.serialNumber,
      location: tool.location,
      status: tool.status,
      assignedTo: tool.assignedTo ?? "",
      qrCode: tool.qrCode ?? "",
      lastMaintenance: toDateInput(tool.lastMaintenance),
      nextMaintenance: toDateInput(tool.nextMaintenance),
    });
    setFormError(null);
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingTool(null);
    setFormError(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFormError(null);

    const input: ToolInput = {
      name: form.name.trim(),
      category: form.category,
      brand: form.brand.trim(),
      model: form.model.trim(),
      serialNumber: form.serialNumber.trim(),
      location: form.location.trim(),
      status: form.status,
      assignedTo: form.assignedTo.trim() || null,
      qrCode: form.qrCode.trim() || null,
      lastMaintenance: form.lastMaintenance || null,
      nextMaintenance: form.nextMaintenance || null,
    };

    const result = editingTool
      ? await updateToolAction(editingTool.id, input)
      : await createToolAction(input);

    if (!result.ok) {
      setFormError(result.error);
      setSubmitting(false);
      return;
    }

    if (editingTool) {
      const updated = result.tool;
      setTools((prev) =>
        prev.map((t) => (t.id === updated.id ? updated : t))
      );
      setFeedback({ kind: "status", message: "Ferramenta atualizada." });
    } else {
      const created = result.tool;
      setTools((prev) => [created, ...prev]);
      setFeedback({ kind: "status", message: "Ferramenta criada." });
    }

    setFormOpen(false);
    setEditingTool(null);
    setSubmitting(false);
    router.refresh();
  }

  async function handleDelete(tool: WorkshopTool) {
    setDeletingId(tool.id);
    const res = await deleteToolAction(tool.id);
    setDeletingId(null);
    setConfirmDeleteId(null);
    if (res.ok) {
      setTools((prev) => prev.filter((t) => t.id !== tool.id));
      setFeedback({ kind: "status", message: "Ferramenta eliminada." });
      router.refresh();
    } else {
      setFeedback({
        kind: "error",
        message: res.error ?? "Não foi possível eliminar a ferramenta.",
      });
    }
  }

  return (
    <div className="flex flex-col gap-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.04]">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#f1ede5]">
            Ferramentas & Equipamentos
          </h1>
          <p className="text-xs text-[#a9adae]">
            Inventário de maquinaria de precisão, pistolas de calor, lâmpadas de inspeção ótica e plotters de corte.
          </p>
        </div>
        {canManageTools && (
          <Button variant="primary" size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            <span>Nova Ferramenta</span>
          </Button>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#a9adae]">Total de Equipamentos</span>
            <Wrench className="h-4 w-4 text-[#d3a548]" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold font-mono text-[#f1ede5]">
              {tools.length} Unidades
            </span>
            <span className="block text-[12px] text-[#a9adae] mt-0.5">
              Inventário registado para esta organização
            </span>
          </div>
        </Card>

        <Card className="p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#a9adae]">Em Utilização Ativa</span>
            <CheckCircle2 className="h-4 w-4 text-[#f7d46d]" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold font-mono text-[#f7d46d]">
              {inUseCount} em Oficina
            </span>
            <span className="block text-[12px] text-[#a9adae] mt-0.5">
              Atribuídos a técnicos em ordens ativas
            </span>
          </div>
        </Card>

        <Card className="p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#a9adae]">Disponíveis na Bancada</span>
            <CheckCircle2 className="h-4 w-4 text-[#68a46b]" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold font-mono text-[#68a46b]">
              {availableCount} Prontos
            </span>
            <span className="block text-[12px] text-[#a9adae] mt-0.5">
              Livres para atribuição
            </span>
          </div>
        </Card>
      </div>

      {feedback && (
        <p
          role={feedback.kind === "error" ? "alert" : "status"}
          className={`text-xs font-semibold ${
            feedback.kind === "error" ? "text-[#f05a50]" : "text-[#68a46b]"
          }`}
        >
          {feedback.message}
        </p>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative max-w-md w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8a9092]" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Pesquisar por equipamento, marca, série ou QR Code..."
            className="h-10 w-full pl-10 pr-4 rounded-md bg-[#101314] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {[
            { id: "all", label: "Todos" },
            { id: "corte", label: "Corte" },
            { id: "iluminacao", label: "Iluminação" },
            { id: "calor", label: "Calor" },
            { id: "limpeza", label: "Limpeza" },
            { id: "medicao", label: "Medição" },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-sm text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                selectedCategory === cat.id
                  ? "bg-[#d3a548] text-[#050606] font-bold shadow"
                  : "bg-[#101314] text-[#a9adae] hover:text-[#f1ede5] border border-white/[0.04]"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tools Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.length === 0 && (
          <Card className="p-6 md:col-span-2 lg:col-span-3 bg-[#101314] border border-white/[0.06]">
            <p className="text-sm font-semibold text-[#f1ede5]">
              {tools.length === 0
                ? "Sem ferramentas registadas nesta organização."
                : "Nenhuma ferramenta corresponde aos filtros."}
            </p>
            <p className="text-xs text-[#a9adae] mt-1">
              {tools.length === 0
                ? "O inventário desta organização ainda não tem equipamentos registados."
                : "Ajusta a pesquisa ou escolhe outra categoria."}
            </p>
          </Card>
        )}
        {filtered.map((tool) => (
          <Card
            key={tool.id}
            className="flex flex-col justify-between p-5 bg-[#101314] border border-white/[0.06] hover:border-[#d3a548]/40 transition-all duration-200"
          >
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-[#d3a548] bg-[#1d1810] px-2 py-0.5 rounded-[6px] border border-[#d3a548]/30 font-bold">
                  {tool.qrCode}
                </span>

                <Badge
                  variant={
                    tool.status === "disponivel"
                      ? "success"
                      : tool.status === "em_uso"
                        ? "in_progress"
                        : "danger"
                  }
                  className="text-[11px]"
                >
                  {toolStatusLabel(tool.status)}
                </Badge>
              </div>

              <div>
                <h3 className="font-bold text-sm text-[#f1ede5]">{tool.name}</h3>
                <span className="text-xs text-[#a9adae]">
                  {tool.brand} · {tool.model}
                </span>
              </div>

              <div className="flex flex-col gap-1.5 p-3 rounded-md bg-[#15191a] border border-white/[0.03] text-xs">
                <div className="flex items-center gap-2 text-[#a9adae]">
                  <MapPin className="h-3.5 w-3.5 text-[#d3a548] shrink-0" />
                  <span>{tool.location}</span>
                </div>

                {tool.assignedTo && (
                  <div className="flex items-center gap-2 text-[#f1ede5]">
                    <User className="h-3.5 w-3.5 text-[#68a46b] shrink-0" />
                    <span>Em uso por: <strong>{tool.assignedTo}</strong></span>
                  </div>
                )}

                <div className="flex items-center justify-between text-[12px] text-[#8a9092] pt-1 mt-1 border-t border-white/[0.04]">
                  <span>Série: <strong className="font-mono text-[#a9adae]">{tool.serialNumber}</strong></span>
                  <span>Próxima manutenção: {formatDatePt(tool.nextMaintenance)}</span>
                </div>
              </div>

              {canManageTools && (
                confirmDeleteId === tool.id ? (
                  <div className="flex flex-col gap-2 rounded-md bg-[#2b1616] border border-[#f05a50]/30 p-3">
                    <span className="text-xs font-semibold text-[#f05a50]">
                      Eliminar {tool.name}? Esta ação não pode ser revertida.
                    </span>
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={deletingId === tool.id}
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        <span>Cancelar</span>
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={deletingId === tool.id}
                        onClick={() => handleDelete(tool)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{deletingId === tool.id ? "A eliminar…" : "Confirmar"}</span>
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Editar ferramenta"
                        onClick={() => openEdit(tool)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Eliminar ferramenta"
                        onClick={() => setConfirmDeleteId(tool.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>

                    {tool.status !== "manutencao" && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={togglingId === tool.id}
                        className="w-full bg-[#15191a] text-[#a9adae]"
                        onClick={() => {
                          setTogglingId(tool.id);
                          setFeedback(null);
                          const next = tool.status === "disponivel" ? "em_uso" : "disponivel";
                          startTransition(async () => {
                            const res = await setToolStatusAction(tool.id, next);
                            if (res.ok) {
                              setTools((prev) =>
                                prev.map((t) =>
                                  t.id === tool.id
                                    ? { ...t, status: next, assignedTo: next === "disponivel" ? undefined : t.assignedTo }
                                    : t
                                )
                              );
                              setFeedback({
                                kind: "status",
                                message: `Estado de ${tool.name} atualizado para ${toolStatusLabel(next)}.`,
                              });
                            } else {
                              setFeedback({
                                kind: "error",
                                message: res.error ?? "Não foi possível atualizar a ferramenta.",
                              });
                            }
                            setTogglingId(null);
                          });
                        }}
                      >
                        <ArrowLeftRight className="h-3.5 w-3.5 mr-1" />
                        <span>
                          {togglingId === tool.id
                            ? "A atualizar…"
                            : tool.status === "disponivel"
                              ? "Marcar em Utilização"
                              : "Devolver à Bancada"}
                        </span>
                      </Button>
                    )}
                  </div>
                )
              )}
            </div>
          </Card>
        ))}
      </div>

      {/* Modal criar/editar */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingTool ? "Editar ferramenta" : "Nova ferramenta"}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-[16px] bg-[#0c0f10] border border-white/[0.08] shadow-2xl"
          >
            <div className="flex items-center justify-between p-5 border-b border-white/[0.08]">
              <div className="flex flex-col">
                <span className="text-sm font-bold text-[#f1ede5]">
                  {editingTool ? "Editar Ferramenta" : "Nova Ferramenta"}
                </span>
                <span className="text-xs text-[#a9adae]">
                  {editingTool
                    ? editingTool.name
                    : "Regista um novo equipamento no inventário."}
                </span>
              </div>
              <button
                type="button"
                onClick={closeForm}
                className="p-1.5 rounded-md text-[#8a9092] hover:text-[#f1ede5] hover:bg-white/[0.06]"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <label htmlFor="tool-name" className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]">
                    Nome
                  </label>
                  <input
                    id="tool-name"
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setField("name", e.target.value)}
                    className="h-10 w-full rounded-md bg-[#101314] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="tool-category" className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]">
                    Categoria
                  </label>
                  <select
                    id="tool-category"
                    value={form.category}
                    onChange={(e) => setField("category", e.target.value as WorkshopTool["category"])}
                    className="h-10 w-full rounded-md bg-[#101314] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3"
                  >
                    {CATEGORY_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="tool-status" className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]">
                    Estado
                  </label>
                  <select
                    id="tool-status"
                    value={form.status}
                    onChange={(e) => setField("status", e.target.value as WorkshopTool["status"])}
                    className="h-10 w-full rounded-md bg-[#101314] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3"
                  >
                    {STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="tool-brand" className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]">
                    Marca
                  </label>
                  <input
                    id="tool-brand"
                    type="text"
                    required
                    value={form.brand}
                    onChange={(e) => setField("brand", e.target.value)}
                    className="h-10 w-full rounded-md bg-[#101314] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="tool-model" className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]">
                    Modelo
                  </label>
                  <input
                    id="tool-model"
                    type="text"
                    required
                    value={form.model}
                    onChange={(e) => setField("model", e.target.value)}
                    className="h-10 w-full rounded-md bg-[#101314] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="tool-serial" className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]">
                    Nº de série
                  </label>
                  <input
                    id="tool-serial"
                    type="text"
                    required
                    value={form.serialNumber}
                    onChange={(e) => setField("serialNumber", e.target.value)}
                    className="h-10 w-full rounded-md bg-[#101314] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3 font-mono"
                  />
                </div>

                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <label htmlFor="tool-location" className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]">
                    Localização
                  </label>
                  <input
                    id="tool-location"
                    type="text"
                    required
                    value={form.location}
                    onChange={(e) => setField("location", e.target.value)}
                    className="h-10 w-full rounded-md bg-[#101314] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="tool-assigned" className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]">
                    Atribuída a
                  </label>
                  <input
                    id="tool-assigned"
                    type="text"
                    value={form.assignedTo}
                    onChange={(e) => setField("assignedTo", e.target.value)}
                    className="h-10 w-full rounded-md bg-[#101314] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="tool-qr" className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]">
                    QR Code
                  </label>
                  <input
                    id="tool-qr"
                    type="text"
                    value={form.qrCode}
                    onChange={(e) => setField("qrCode", e.target.value)}
                    placeholder="Gerado automaticamente"
                    className="h-10 w-full rounded-md bg-[#101314] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] placeholder-[#8a9092] outline-none px-3 font-mono"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="tool-last" className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]">
                    Última manutenção
                  </label>
                  <input
                    id="tool-last"
                    type="date"
                    value={form.lastMaintenance}
                    onChange={(e) => setField("lastMaintenance", e.target.value)}
                    className="h-10 w-full rounded-md bg-[#101314] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3 font-mono"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="tool-next" className="text-[11px] uppercase font-bold tracking-wider text-[#d3a548]">
                    Próxima manutenção
                  </label>
                  <input
                    id="tool-next"
                    type="date"
                    value={form.nextMaintenance}
                    onChange={(e) => setField("nextMaintenance", e.target.value)}
                    className="h-10 w-full rounded-md bg-[#101314] border border-white/[0.08] focus:border-[#d3a548] text-xs text-[#f1ede5] outline-none px-3 font-mono"
                  />
                </div>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="rounded-md bg-[#2b1616] border border-[#c96a6a]/40 px-3 py-2 text-xs text-[#c96a6a]"
                >
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={closeForm}
                  disabled={submitting}
                >
                  <span>Cancelar</span>
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={submitting}>
                  <span>
                    {submitting
                      ? "A guardar…"
                      : editingTool
                        ? "Guardar Alterações"
                        : "Criar Ferramenta"}
                  </span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
