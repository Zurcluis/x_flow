import type {
  BenchmarkConfidence,
  PanelTimeBenchmark,
  TimeBookServiceType,
  VehicleTimeBookModel,
} from "@/domains/timebook/types";
import { panelLabel, panelOrder } from "@/domains/timebook/panels";

export interface TimeBookEntryRow {
  make: string;
  model: string;
  generationYear: number;
  bodyType: string;
  vehicleId: string;
  serviceTitle: string;
  workOrderId: string;
  estimatedHours: number;
  phaseKey: string;
  hoursSpent: number;
  notes: string | null;
  createdAt?: string | null;
}

/** Registo real (fechado) de uma peça marcada como concluída. */
export interface TimeBookPanelRow {
  make: string;
  model: string;
  generationYear: number;
  bodyType: string;
  vehicleId: string;
  serviceTitle: string;
  workOrderId: string;
  estimatedHours: number;
  panelCode: string;
  minutes: number;
  recordedAt?: string | null;
}

export const PHASE_NAMES: Record<string, string> = {
  prep_decontamination: "Preparação e Descontaminação",
  disassembly: "Desmontagem",
  film_cutting: "Corte de Filme",
  application: "Aplicação",
  assembly: "Montagem",
  thermal_cure: "Cura Térmica",
  detailing_finish: "Detalhes e Acabamento",
  quality_control: "Controlo de Qualidade",
  subcontracted: "Subcontratação",
};

const AUTO_NOTES = new Set(["Conclusão de fase"]);

export function confidence(samples: number): BenchmarkConfidence {
  if (samples >= 15) return "reliable";
  if (samples >= 5) return "learning";
  return "initial";
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

/**
 * Wrap, PPF e Color PPF nunca são agregados no mesmo benchmark (TB-003).
 * "Color PPF" é verificado primeiro porque também contém "PPF".
 */
export function classifyService(serviceTitle: string): TimeBookServiceType {
  const title = serviceTitle.toLowerCase();
  if (/(colou?r|cor)\s*ppf/.test(title) || title.includes("ppf de cor")) return "Color PPF";
  if (title.includes("wrap") || title.includes("vinil")) return "Wrap";
  if (title.includes("ppf")) return "PPF";
  return "Outro";
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function maxIso(current: string | null, candidate: string | null | undefined): string | null {
  if (!candidate) return current;
  if (!current) return candidate;
  return new Date(candidate).getTime() > new Date(current).getTime() ? candidate : current;
}

interface ModelGroup {
  make: string;
  model: string;
  generationYear: number;
  bodyType: string;
  serviceCategory: string;
  workOrderIds: Set<string>;
  estimatedHoursByWorkOrder: Map<string, number>;
  totalHoursByWorkOrder: Map<string, number>;
  /** phaseKey -> workOrderId -> horas */
  phases: Map<string, Map<string, number>>;
  /** panelCode -> workOrderId -> minutos */
  parts: Map<string, Map<string, number>>;
  lastSampleAt: string | null;
}

function groupKey(row: {
  make: string;
  model: string;
  generationYear: number;
  bodyType: string;
  serviceTitle: string;
}): { key: string; serviceCategory: string } {
  const serviceCategory = row.serviceTitle.trim() || "Serviço não especificado";
  const key = [
    row.make,
    row.model,
    row.generationYear,
    row.bodyType,
    serviceCategory.toLowerCase(),
  ].join("|");
  return { key, serviceCategory };
}

function ensureGroup(
  byModel: Map<string, ModelGroup>,
  row: { make: string; model: string; generationYear: number; bodyType: string; serviceTitle: string }
): ModelGroup {
  const { key, serviceCategory } = groupKey(row);
  let group = byModel.get(key);
  if (!group) {
    group = {
      make: row.make,
      model: row.model,
      generationYear: row.generationYear,
      bodyType: row.bodyType,
      serviceCategory,
      workOrderIds: new Set(),
      estimatedHoursByWorkOrder: new Map(),
      totalHoursByWorkOrder: new Map(),
      phases: new Map(),
      parts: new Map(),
      lastSampleAt: null,
    };
    byModel.set(key, group);
  }
  return group;
}

function addToNested(
  map: Map<string, Map<string, number>>,
  outerKey: string,
  innerKey: string,
  value: number
): void {
  let inner = map.get(outerKey);
  if (!inner) {
    inner = new Map();
    map.set(outerKey, inner);
  }
  inner.set(innerKey, round2((inner.get(innerKey) ?? 0) + value));
}

function benchmarkFrom(
  code: string,
  name: string,
  serviceType: TimeBookServiceType,
  minutesByWorkOrder: Map<string, number>
): PanelTimeBenchmark {
  const values = [...minutesByWorkOrder.values()];
  return {
    panelCode: code,
    panelName: name,
    serviceType,
    medianMinutes: Math.round(median(values)),
    minMinutes: Math.round(Math.min(...values)),
    maxMinutes: Math.round(Math.max(...values)),
    sampleCount: values.length,
    confidence: confidence(values.length),
  };
}

/**
 * Constrói benchmarks apenas com registos reais.
 *
 * - Fases: só ordens de trabalho concluídas; os lançamentos automáticos de
 *   conclusão de fase (horas estimadas) são excluídos.
 * - Peças: só peças marcadas como concluídas e registos fechados (cronómetro
 *   parado ou lançamento manual).
 *
 * Cada grupo é modelo + ano + carroçaria + serviço; cada ordem de trabalho
 * conta como uma amostra (a mesma viatura pode repetir o serviço).
 */
export function buildTimeBookModels(
  rows: TimeBookEntryRow[],
  panelRows: TimeBookPanelRow[] = []
): VehicleTimeBookModel[] {
  const byModel = new Map<string, ModelGroup>();

  for (const row of rows) {
    const notes = (row.notes ?? "").trim();
    if (AUTO_NOTES.has(notes) || !(row.hoursSpent > 0)) continue;

    const group = ensureGroup(byModel, row);
    group.workOrderIds.add(row.workOrderId);
    group.totalHoursByWorkOrder.set(
      row.workOrderId,
      round2((group.totalHoursByWorkOrder.get(row.workOrderId) ?? 0) + row.hoursSpent)
    );
    if (!group.estimatedHoursByWorkOrder.has(row.workOrderId)) {
      group.estimatedHoursByWorkOrder.set(row.workOrderId, row.estimatedHours);
    }
    addToNested(group.phases, row.phaseKey, row.workOrderId, row.hoursSpent * 60);
    group.lastSampleAt = maxIso(group.lastSampleAt, row.createdAt);
  }

  for (const row of panelRows) {
    if (!(row.minutes > 0)) continue;
    const group = ensureGroup(byModel, row);
    if (!group.estimatedHoursByWorkOrder.has(row.workOrderId)) {
      group.estimatedHoursByWorkOrder.set(row.workOrderId, row.estimatedHours);
    }
    addToNested(group.parts, row.panelCode, row.workOrderId, row.minutes);
    group.lastSampleAt = maxIso(group.lastSampleAt, row.recordedAt);
  }

  const results: VehicleTimeBookModel[] = [];

  for (const [key, group] of byModel) {
    const serviceType = classifyService(group.serviceCategory);

    const panels: PanelTimeBenchmark[] = [...group.phases].map(([phaseKey, byWorkOrder]) =>
      benchmarkFrom(phaseKey, PHASE_NAMES[phaseKey] ?? phaseKey, serviceType, byWorkOrder)
    );
    panels.sort((a, b) => b.medianMinutes - a.medianMinutes);

    const parts: PanelTimeBenchmark[] = [...group.parts].map(([panelCode, byWorkOrder]) =>
      benchmarkFrom(panelCode, panelLabel(panelCode), serviceType, byWorkOrder)
    );
    parts.sort((a, b) => panelOrder(a.panelCode) - panelOrder(b.panelCode));

    // Amostras de viatura completa: obras concluídas com horas reais por fase.
    // Sem essas, conta o maior número de obras com peças concluídas.
    const partSamples = Math.max(0, ...parts.map((part) => part.sampleCount));
    const sampleCount = group.workOrderIds.size > 0 ? group.workOrderIds.size : partSamples;

    const estimatedIds =
      group.workOrderIds.size > 0
        ? [...group.workOrderIds]
        : [...group.estimatedHoursByWorkOrder.keys()];
    const estimates = estimatedIds
      .map((id) => group.estimatedHoursByWorkOrder.get(id) ?? 0)
      .filter((value) => value > 0);

    results.push({
      id: `tb-${slug(key)}`,
      make: group.make,
      model: group.model,
      generationYear: group.generationYear,
      bodyType: group.bodyType,
      serviceType,
      serviceCategory: group.serviceCategory,
      totalEstimatedHours: round2(median(estimates)),
      totalMedianHours: round2(median([...group.totalHoursByWorkOrder.values()])),
      totalSamples: sampleCount,
      overallConfidence: confidence(sampleCount),
      panels,
      parts,
      lastSampleAt: group.lastSampleAt,
    });
  }

  return results.sort(
    (a, b) =>
      b.totalSamples - a.totalSamples ||
      a.make.localeCompare(b.make) ||
      a.model.localeCompare(b.model) ||
      a.serviceCategory.localeCompare(b.serviceCategory)
  );
}

// ─── Estado das peças numa obra em curso ─────────────────────────────────────

export interface PanelEntryLike {
  panelCode: string;
  source: "timer" | "manual";
  endedAt: string | null;
  minutes: number | null;
  id: string;
  startedAt: string | null;
}

/**
 * Deriva o estado de uma peça: concluída (marcada), em curso (tem tempo ou
 * cronómetro a correr) ou por fazer.
 */
export function derivePanelStatus(
  entries: PanelEntryLike[],
  completed: boolean
): { status: "pending" | "in_progress" | "completed"; totalMinutes: number; running: PanelEntryLike | null } {
  const running =
    entries.find((entry) => entry.source === "timer" && entry.endedAt === null && entry.minutes === null) ??
    null;
  const totalMinutes = round2(
    entries.reduce((sum, entry) => sum + (entry.minutes && entry.minutes > 0 ? entry.minutes : 0), 0)
  );
  const status = completed
    ? "completed"
    : running || totalMinutes > 0
      ? "in_progress"
      : "pending";
  return { status, totalMinutes, running };
}

/** Minutos de um cronómetro (arredondados a 2 casas) ou null se for descartável. */
export function timerMinutes(startedAt: string, endedAt: string): number | null {
  const ms = new Date(endedAt).getTime() - new Date(startedAt).getTime();
  if (!Number.isFinite(ms) || ms < 30_000) return null;
  return round2(Math.min(ms / 60_000, 1440));
}
