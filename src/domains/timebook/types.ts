export type BenchmarkConfidence = "initial" | "learning" | "reliable";

export type TimeBookServiceType = "PPF" | "Wrap" | "Color PPF" | "Outro";

export interface PanelTimeBenchmark {
  panelCode: string;
  panelName: string;
  serviceType: TimeBookServiceType;
  medianMinutes: number;
  minMinutes: number;
  maxMinutes: number;
  sampleCount: number;
  confidence: BenchmarkConfidence;
}

export interface VehicleTimeBookModel {
  id: string;
  make: string;
  model: string;
  generationYear: number;
  bodyType: string;
  serviceType: TimeBookServiceType;
  serviceCategory: string;
  totalEstimatedHours: number;
  totalMedianHours: number;
  totalSamples: number;
  overallConfidence: BenchmarkConfidence;
  /** Tempos por fase (preparação, aplicação, montagem…). */
  panels: PanelTimeBenchmark[];
  /** Tempos reais por peça/painel (peças marcadas como concluídas). */
  parts?: PanelTimeBenchmark[];
  /** Data ISO da amostra real mais recente. */
  lastSampleAt?: string | null;
  notes?: string;
}

// ─── Registo de tempos por peça (obra em curso) ─────────────────────────────

export type PanelTrackingStatus = "pending" | "in_progress" | "completed";
export type PanelTimeSource = "timer" | "manual";

export type PanelPhaseKey =
  | "prep_decontamination"
  | "disassembly"
  | "film_cutting"
  | "application"
  | "assembly"
  | "thermal_cure"
  | "detailing_finish"
  | "quality_control";

export interface PanelTimeEntry {
  id: string;
  panelCode: string;
  phaseKey: PanelPhaseKey;
  source: PanelTimeSource;
  startedAt: string | null;
  endedAt: string | null;
  /** null enquanto o cronómetro está a correr. */
  minutes: number | null;
  technicianName: string;
  notes: string | null;
  createdAt: string;
}

export interface PanelProgress {
  panelCode: string;
  status: PanelTrackingStatus;
  /** Minutos fechados (exclui o cronómetro em curso). */
  totalMinutes: number;
  runningEntryId: string | null;
  runningStartedAt: string | null;
  completedAt: string | null;
  entries: PanelTimeEntry[];
}

export interface TrackableWorkOrder {
  /** Identificador do item: UUID da obra, ou `appt:<appointmentId>` se ainda não tiver obra criada. */
  id: string;
  workOrderId: string | null;
  appointmentId: string | null;
  source: "agenda" | "production";
  workOrderNumber: string;
  serviceTitle: string;
  status: string;
  estimatedHours: number;
  startTime: string | null;
  endTime: string | null;
  vehicleId: string;
  make: string;
  model: string;
  generationYear: number;
  bodyType: string;
  plateDisplay: string;
}

export interface WorkOrderPanelBoard {
  workOrder: TrackableWorkOrder;
  panels: PanelProgress[];
  /** Hora do servidor, para alinhar o cronómetro no cliente. */
  serverNow: string;
}

// ─── Picar o ponto (presença na oficina) ─────────────────────────────────────

export interface WorkshopClockEntry {
  id: string;
  personName: string;
  clockInAt: string;
  clockOutAt: string | null;
  minutes: number | null;
  notes: string | null;
}

export interface WorkshopClockSummary {
  openEntry: WorkshopClockEntry | null;
  todayMinutes: number;
  weekMinutes: number;
  recentEntries: WorkshopClockEntry[];
  serverNow: string;
}

export interface RunningPanelTimerInfo {
  entryId: string;
  workOrderId: string;
  vehicleLabel: string;
  panelCode: string;
  panelLabel: string;
  phaseKey: PanelPhaseKey;
  startedAt: string;
  serverNow: string;
}

export interface B2BVehicleEntry {
  id: string;
  plate: string;
  make: string;
  model: string;
  service: string;
  status: "scheduled" | "in_production" | "qc" | "ready" | "delivered";
  deliveryDueDate: string;
  assignedTechnician: string;
  amountCents: number;
}

export interface B2BAccount {
  id: string;
  companyName: string;
  tradeName: string;
  nif: string;
  contactPerson: string;
  contactEmail: string;
  contactPhone: string;
  discountRate: number; // e.g. 15%
  paymentTermsDays: number; // 30 days
  currentBalanceCents: number;
  totalBilledCents: number;
  fleetVehicles: B2BVehicleEntry[];
}
