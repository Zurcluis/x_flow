"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Clock,
  Car,
  Layers,
  CheckCircle2,
  Info,
  Calculator,
  Search,
  Wrench,
  BookOpen,
  CalendarClock,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BODY_TYPE_LABELS, type BodyType } from "@/domains/vehicles/types";
import type { WeeklyForecastSummary } from "@/domains/timebook/forecast";
import type {
  BenchmarkConfidence,
  PanelTimeBenchmark,
  TimeBookServiceType,
  TrackableWorkOrder,
  VehicleTimeBookModel,
  WorkOrderPanelBoard,
  WorkshopClockSummary,
} from "@/domains/timebook/types";
import { WorkOrderPanelTracker } from "@/components/xflow/timebook/WorkOrderPanelTracker";
import { WeeklyForecastView } from "@/components/xflow/timebook/WeeklyForecastView";
import { TimeClockWidget } from "@/components/xflow/timebook/TimeClockWidget";
import { formatDate, formatMinutes, replaceUrlParams } from "@/components/xflow/timebook/format";

const PRIMARY_LINK_CLASS =
  "inline-flex h-9 items-center justify-center gap-2 rounded-sm border border-[#e7c77c]/30 bg-gradient-to-r from-[#d3a548] to-[#a77c2e] px-3 text-xs font-semibold text-[#050606] shadow-[0_4px_20px_rgba(211,165,72,0.25)] transition-all duration-150 hover:brightness-110 active:scale-[0.98]";

const SERVICE_FILTERS: readonly ("Todos" | TimeBookServiceType)[] = [
  "Todos",
  "Wrap",
  "PPF",
  "Color PPF",
  "Outro",
];

function ConfidenceBadge({
  confidence,
  compact = false,
}: {
  confidence: BenchmarkConfidence;
  compact?: boolean;
}) {
  switch (confidence) {
    case "reliable":
      return (
        <Badge
          variant="outline"
          title="15 ou mais viaturas concluídas"
          className="bg-[#68a46b]/15 text-[#68a46b] border-[#68a46b]/30 text-xs font-semibold px-2.5 py-0.5 whitespace-nowrap"
        >
          <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
          {compact ? "Fiável" : "Fiável (15+ viaturas)"}
        </Badge>
      );
    case "learning":
      return (
        <Badge
          variant="outline"
          title="Entre 5 e 14 viaturas concluídas"
          className="bg-[#d3a548]/15 text-[#f7d46d] border-[#d3a548]/30 text-xs font-semibold px-2.5 py-0.5 whitespace-nowrap"
        >
          <Clock className="h-3.5 w-3.5 mr-1" />
          {compact ? "Aprendizagem" : "Em aprendizagem (5-14 viaturas)"}
        </Badge>
      );
    case "initial":
    default:
      return (
        <Badge
          variant="outline"
          title="Menos de 5 viaturas concluídas"
          className="bg-[#6e93b5]/15 text-[#6e93b5] border-[#6e93b5]/30 text-xs font-semibold px-2.5 py-0.5 whitespace-nowrap"
        >
          <Info className="h-3.5 w-3.5 mr-1" />
          {compact ? "Inicial" : "Inicial (<5 viaturas)"}
        </Badge>
      );
  }
}

function BenchmarkTable({
  title,
  columnLabel,
  emptyText,
  caption,
  rows,
}: {
  title: string;
  columnLabel: string;
  emptyText: string;
  caption: string;
  rows: PanelTimeBenchmark[];
}) {
  return (
    <Card className="border-white/[0.08] bg-[#101314] p-6">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#d3a548]" />
          <h3 className="text-base font-bold text-[#f1ede5]">
            {title} ({rows.length})
          </h3>
        </div>
        <span className="text-xs text-[#8a9092]">Mediana e intervalo por obra concluída</span>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-md border border-dashed border-white/[0.08] px-4 py-6 text-center text-xs text-[#8a9092]">
          {emptyText}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs">
            <caption className="sr-only">{caption}</caption>
            <thead className="border-b border-white/[0.08] text-[11px] uppercase tracking-wider text-[#8a9092]">
              <tr>
                <th scope="col" className="pb-3 font-semibold">{columnLabel}</th>
                <th scope="col" className="pb-3 text-center font-semibold">Serviço</th>
                <th scope="col" className="pb-3 text-right font-semibold">Mediana</th>
                <th scope="col" className="pb-3 text-right font-semibold">Intervalo</th>
                <th scope="col" className="pb-3 text-center font-semibold">Amostras</th>
                <th scope="col" className="pb-3 pl-3 text-center font-semibold">Confiança</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {rows.map((item) => (
                <tr key={item.panelCode} className="transition-colors hover:bg-white/[0.02]">
                  <td className="py-3.5 pr-3">
                    <span className="block font-bold text-[#f1ede5]">{item.panelName}</span>
                    <span className="font-mono text-[11px] text-[#8a9092]">{item.panelCode}</span>
                  </td>
                  <td className="px-3 py-3.5 text-center">
                    <Badge
                      variant="outline"
                      className="border-white/10 bg-[#15191a] px-2 py-0.5 text-[11px] text-[#f1ede5]"
                    >
                      {item.serviceType}
                    </Badge>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono font-bold text-[#f7d46d]">
                    {formatMinutes(item.medianMinutes)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3.5 text-right font-mono text-[#a9adae]">
                    {formatMinutes(item.minMinutes)} – {formatMinutes(item.maxMinutes)}
                  </td>
                  <td className="px-3 py-3.5 text-center font-mono text-[#f1ede5]">
                    {item.sampleCount}
                  </td>
                  <td className="py-3.5 pl-3 text-center">
                    <ConfidenceBadge confidence={item.confidence} compact />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export function TimeBookView({
  initialModels,
  canUseConfigurator,
  workOrders = [],
  initialBoard = null,
  initialForecast = null,
  initialClock = null,
  initialTab,
  initialPanelCode,
  initialModelId,
  initialServiceFilter,
}: {
  initialModels: VehicleTimeBookModel[];
  canUseConfigurator: boolean;
  workOrders?: TrackableWorkOrder[];
  initialBoard?: WorkOrderPanelBoard | null;
  initialForecast?: WeeklyForecastSummary | null;
  initialClock?: WorkshopClockSummary | null;
  initialTab?: "tracker" | "forecast" | "library";
  initialPanelCode?: string;
  initialModelId?: string;
  initialServiceFilter?: string;
}) {
  const [activeTab, setActiveTab] = useState<"tracker" | "forecast" | "library">(() =>
    initialTab ?? (workOrders.length > 0 || initialModels.length === 0 ? "tracker" : "library")
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [serviceFilter, setServiceFilter] = useState<"Todos" | TimeBookServiceType>(() =>
    SERVICE_FILTERS.includes(initialServiceFilter as "Todos" | TimeBookServiceType)
      ? (initialServiceFilter as "Todos" | TimeBookServiceType)
      : "Todos"
  );
  const [selectedModelId, setSelectedModelId] = useState<string>(
    () =>
      (initialModelId && initialModels.some((m) => m.id === initialModelId)
        ? initialModelId
        : initialModels[0]?.id) ?? ""
  );

  const selectTab = (tab: "tracker" | "forecast" | "library") => {
    setActiveTab(tab);
    replaceUrlParams({ tab });
  };

  const filteredModels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return initialModels.filter((model) => {
      if (serviceFilter !== "Todos" && model.serviceType !== serviceFilter) return false;
      if (!q) return true;
      return `${model.make} ${model.model} ${model.serviceCategory} ${model.generationYear}`
        .toLowerCase()
        .includes(q);
    });
  }, [initialModels, searchQuery, serviceFilter]);

  const activeModel =
    filteredModels.find((model) => model.id === selectedModelId) || filteredModels[0];
  const activeModelId = activeModel?.id ?? "";

  return (
    <div className="flex flex-col gap-6 pb-12">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-white/[0.04] pb-4 sm:flex-row sm:items-center">
        <div className="flex flex-col">
          <span className="text-xs font-medium text-[#a9adae]">
            Biblioteca técnica de produtividade
          </span>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-[#f1ede5]">
            <Clock className="h-6 w-6 text-[#d3a548]" />
            Time Book
          </h1>
          <p className="mt-1 text-xs text-[#a9adae]">
            Regista tempos reais peça a peça nas obras em curso e consulta benchmarks
            calculados a partir de trabalhos concluídos.
          </p>
        </div>

        {canUseConfigurator && (
          <Link href="/quotes/new" className={PRIMARY_LINK_CLASS}>
            <Calculator className="h-4 w-4" />
            <span>Criar orçamento</span>
          </Link>
        )}
      </div>

      {/* Picar o ponto (presença na oficina) */}
      {initialClock && <TimeClockWidget initialClock={initialClock} />}

      {/* Navegação principal: Registo por Peça vs Previsão vs Biblioteca */}
      <div
        className="flex flex-wrap items-center gap-2 border-b border-white/[0.06] pb-3"
        role="tablist"
        aria-label="Secções do Time Book"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "tracker"}
          onClick={() => selectTab("tracker")}
          className={`inline-flex h-9 items-center gap-2 rounded-sm px-4 text-xs font-semibold transition-all cursor-pointer ${
            activeTab === "tracker"
              ? "bg-[#d3a548] text-[#050606] shadow-md"
              : "border border-white/[0.08] bg-[#101314] text-[#a9adae] hover:border-white/20 hover:text-[#f1ede5]"
          }`}
        >
          <Wrench className="h-3.5 w-3.5" />
          <span>Registo por Peça</span>
          <span
            className={`rounded-xs px-1.5 py-0.5 font-mono text-[10px] ${
              activeTab === "tracker" ? "bg-[#050606]/15 text-[#050606]" : "bg-white/[0.06]"
            }`}
          >
            {workOrders.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "forecast"}
          onClick={() => selectTab("forecast")}
          className={`inline-flex h-9 items-center gap-2 rounded-sm px-4 text-xs font-semibold transition-all cursor-pointer ${
            activeTab === "forecast"
              ? "bg-[#d3a548] text-[#050606] shadow-md"
              : "border border-white/[0.08] bg-[#101314] text-[#a9adae] hover:border-white/20 hover:text-[#f1ede5]"
          }`}
        >
          <CalendarClock className="h-3.5 w-3.5" />
          <span>Previsão & Urgências</span>
          {initialForecast && (
            <span
              className={`rounded-xs px-1.5 py-0.5 font-mono text-[10px] ${
                activeTab === "forecast" ? "bg-[#050606]/15 text-[#050606]" : "bg-white/[0.06]"
              }`}
            >
              {initialForecast.remainingFreeFromNowHours}h livres
            </span>
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "library"}
          onClick={() => selectTab("library")}
          className={`inline-flex h-9 items-center gap-2 rounded-sm px-4 text-xs font-semibold transition-all cursor-pointer ${
            activeTab === "library"
              ? "bg-[#d3a548] text-[#050606] shadow-md"
              : "border border-white/[0.08] bg-[#101314] text-[#a9adae] hover:border-white/20 hover:text-[#f1ede5]"
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span>Biblioteca de Benchmarks</span>
          <span
            className={`rounded-xs px-1.5 py-0.5 font-mono text-[10px] ${
              activeTab === "library" ? "bg-[#050606]/15 text-[#050606]" : "bg-white/[0.06]"
            }`}
          >
            {initialModels.length}
          </span>
        </button>
      </div>

      {activeTab === "tracker" ? (
        <WorkOrderPanelTracker
          workOrders={workOrders}
          initialBoard={initialBoard}
          benchmarkModels={initialModels}
          initialPanelCode={initialPanelCode}
        />
      ) : activeTab === "forecast" && initialForecast ? (
        <WeeklyForecastView
          initialForecast={initialForecast}
          benchmarkModels={initialModels}
        />
      ) : (
        <>
          {/* Methodological transparency */}
          <div className="flex items-start gap-3 rounded-md border border-white/[0.08] bg-[#15191a] p-4">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#d3a548]" />
            <div className="text-xs leading-relaxed text-[#a9adae]">
              <span className="mb-0.5 block font-bold text-[#f1ede5]">
                Transparência metodológica
              </span>
              Só entram registos reais de peças marcadas como concluídas e ordens de
              trabalho <strong className="text-[#f1ede5]">concluídas</strong>. Os
              lançamentos automáticos de conclusão de fase (horas estimadas) são
              excluídos. A meta de maturidade é de{" "}
              <strong className="text-[#f7d46d]">10 a 15 viaturas comparáveis</strong>.
            </div>
          </div>

          {initialModels.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-white/[0.08] bg-[#101314]/60 px-6 py-16 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#d3a548]/10 text-[#d3a548]">
                <Search className="h-6 w-6" />
              </div>
              <h2 className="text-base font-bold text-[#f1ede5]">
                Ainda não há benchmarks suficientes
              </h2>
              <p className="max-w-md text-xs leading-relaxed text-[#8a9092]">
                Regista e conclui peças no separador &ldquo;Registo por Peça&rdquo; ou conclui
                ordens de trabalho com registos reais de horas em Produção.
              </p>
            </div>
          ) : (
            <>
              {/* Pesquisa e filtro por tipo de serviço */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1 sm:max-w-xs">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8a9092]" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Pesquisar marca, modelo ou serviço..."
                    aria-label="Pesquisar modelos no Time Book"
                    className="h-9 w-full rounded-sm border border-white/10 bg-[#101314] pl-9 pr-3 text-xs text-[#f1ede5] placeholder:text-[#8a9092] outline-none focus:border-[#d3a548]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {SERVICE_FILTERS.map((filter) => (
                    <button
                      key={filter}
                      type="button"
                      onClick={() => {
                        setServiceFilter(filter);
                        replaceUrlParams({ service: filter === "Todos" ? null : filter });
                      }}
                      className={`h-8 rounded-sm px-3 text-xs font-medium transition-colors cursor-pointer ${
                        serviceFilter === filter
                          ? "bg-[#d3a548]/20 text-[#f7d46d] border border-[#d3a548]/40"
                          : "border border-white/[0.06] bg-[#101314] text-[#a9adae] hover:border-white/20 hover:text-[#f1ede5]"
                      }`}
                    >
                      {filter}
                    </button>
                  ))}
                </div>
              </div>

              {!activeModel ? (
                <p className="rounded-md border border-dashed border-white/[0.08] px-4 py-8 text-center text-xs text-[#8a9092]">
                  Nenhum modelo corresponde ao filtro selecionado.
                </p>
              ) : (
                <>
                  {/* Model selection tabs */}
                  <div
                    className="flex items-center gap-2 overflow-x-auto border-b border-white/[0.06] pb-2"
                    role="group"
                    aria-label="Selecionar modelo"
                  >
                    {filteredModels.map((model) => {
                      const bodyLabel =
                        BODY_TYPE_LABELS[model.bodyType as BodyType] ?? model.bodyType;
                      return (
                        <button
                          key={model.id}
                          type="button"
                          onClick={() => {
                            setSelectedModelId(model.id);
                            replaceUrlParams({ model: model.id });
                          }}
                          aria-pressed={activeModelId === model.id}
                          className={`flex items-center gap-2 whitespace-nowrap rounded-md px-4 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                            activeModelId === model.id
                              ? "bg-[#d3a548] text-[#050606] shadow-lg"
                              : "border border-white/[0.06] bg-[#101314] text-[#a9adae] hover:border-white/20 hover:text-[#f1ede5]"
                          }`}
                        >
                          <Car className="h-4 w-4 shrink-0" />
                          <span>
                            {model.make} {model.model} · {model.serviceCategory} (
                            {model.generationYear || "—"}, {bodyLabel})
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Selected model overview */}
                  <div className="flex flex-col justify-between gap-6 rounded-lg border border-white/[0.08] bg-gradient-to-br from-[#15191a] via-[#101314] to-[#080a0b] p-6 shadow-xl md:flex-row md:items-center">
                    <div className="flex flex-col gap-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="text-2xl font-bold tracking-tight text-[#f1ede5]">
                          {activeModel.make} {activeModel.model}
                        </h2>
                        <ConfidenceBadge confidence={activeModel.overallConfidence} />
                      </div>
                      <span className="text-xs text-[#a9adae]">
                        Serviço:{" "}
                        <strong className="text-[#f7d46d]">{activeModel.serviceCategory}</strong>{" "}
                        ({activeModel.serviceType}) • Ano: {activeModel.generationYear || "—"} •
                        Estilo:{" "}
                        {BODY_TYPE_LABELS[activeModel.bodyType as BodyType] ??
                          (activeModel.bodyType || "—")}
                      </span>
                      <span className="text-[11px] text-[#8a9092]">
                        Última amostra: {formatDate(activeModel.lastSampleAt)}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 self-start sm:grid-cols-3 md:self-auto">
                      <div className="rounded-md border border-white/[0.04] bg-[#101314] p-3">
                        <span className="mb-1 block text-[11px] font-bold uppercase text-[#8a9092]">
                          Mediana Real
                        </span>
                        <span className="font-mono text-lg font-bold text-[#f7d46d]">
                          {activeModel.totalMedianHours}h
                        </span>
                        <span className="mt-0.5 block text-[11px] text-[#8a9092]">
                          por obra concluída
                        </span>
                      </div>
                      <div className="rounded-md border border-white/[0.04] bg-[#101314] p-3">
                        <span className="mb-1 block text-[11px] font-bold uppercase text-[#8a9092]">
                          Mediana Planeada
                        </span>
                        <span className="font-mono text-lg font-bold text-[#f1ede5]">
                          {activeModel.totalEstimatedHours}h
                        </span>
                        <span className="mt-0.5 block text-[11px] text-[#8a9092]">
                          por obra concluída
                        </span>
                      </div>
                      <div className="rounded-md border border-white/[0.04] bg-[#101314] p-3">
                        <span className="mb-1 block text-[11px] font-bold uppercase text-[#8a9092]">
                          Amostras
                        </span>
                        <span className="font-mono text-lg font-bold text-[#68a46b]">
                          {activeModel.totalSamples}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-[#8a9092]">
                          obras concluídas
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Tempos por Peça */}
                  {(activeModel.parts?.length ?? 0) > 0 && (
                    <BenchmarkTable
                      title="Tempos por peça"
                      columnLabel="Peça / Painel"
                      emptyText="Sem peças concluídas com registo real para este modelo."
                      caption={`Tempos por peça para ${activeModel.make} ${activeModel.model}, ${activeModel.serviceCategory}`}
                      rows={activeModel.parts ?? []}
                    />
                  )}

                  {/* Tempos por Fase */}
                  <BenchmarkTable
                    title="Tempos por fase"
                    columnLabel="Fase"
                    emptyText="Sem fases com registos reais para este modelo."
                    caption={`Tempos por fase para ${activeModel.make} ${activeModel.model}, ${activeModel.serviceCategory}`}
                    rows={activeModel.panels}
                  />
                </>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
