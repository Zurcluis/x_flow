export type PhaseKey =
  | "prep_decontamination"
  | "disassembly"
  | "film_cutting"
  | "application"
  | "assembly"
  | "thermal_cure"
  | "detailing_finish"
  | "quality_control"
  | "subcontracted";

export type PhaseStatus = "pending" | "in_progress" | "completed";

export interface WorkOrderChecklistItem {
  id: string;
  phaseKey: PhaseKey;
  label: string;
  isCompleted: boolean;
  completedByName?: string;
  completedAt?: string;
}

export interface WorkOrderPhase {
  id: string;
  workOrderId: string;
  phaseKey: PhaseKey;
  name: string;
  status: PhaseStatus;
  orderIndex: number;
  startedAt?: string;
  completedAt?: string;
  estimatedHours: number;
  actualHours: number;
  checklist: WorkOrderChecklistItem[];
}

export interface WorkOrderTimeEntry {
  id: string;
  workOrderId: string;
  phaseKey: PhaseKey;
  technicianName: string;
  hoursSpent: number;
  notes?: string;
  createdAt: string;
}

export interface MaterialUsage {
  id: string;
  workOrderId: string;
  materialId: string;
  materialName: string;
  batchNumber: string;
  supplierName?: string;
  estimatedMeters: number;
  actualMeters: number;
  scrapPercentage: number;
  rollWidthMeters: number;
  costPerMeter: number;
}

export interface WorkOrderComment {
  id: string;
  workOrderId: string;
  authorProfileId?: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface WorkOrderPanelSummary {
  panelCode: string;
  status: "in_progress" | "completed";
  totalMinutes: number;
  hasRunningTimer: boolean;
  lastTechnicianName?: string;
}

export interface WorkOrderLinkedRecords {
  customer?: {
    id: string;
    name: string;
    phone?: string;
    email?: string;
  };
  vehicle?: {
    id: string;
    plate: string;
    makeModel: string;
    color?: string;
    bodyType?: string;
  };
  quote?: {
    id: string;
    quoteNumber: string;
    status: string;
    totalWithVat?: number;
    depositAmount?: number;
    depositStatus?: string;
  };
  checkin?: {
    id: string;
    status: string;
    createdAt: string;
  };
  appointments: Array<{
    id: string;
    startTime: string;
    endTime: string;
    status: string;
    bayName: string;
    estimatedHours: number;
  }>;
  qcInspection?: {
    id: string;
    status: string;
    certificateNumber?: string;
    approvedAt?: string;
  };
  deliveries: Array<{
    id: string;
    deliveredAt: string;
    receiverName: string;
  }>;
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    paymentStatus: string;
    totalAmount?: number;
    issuedAt: string;
  }>;
  warranties: Array<{
    id: string;
    certificateNumber: string;
    materialName: string;
    warrantyYears: number;
    status: string;
  }>;
}

export type QCCategory = "finish" | "edges" | "alignment" | "cleanliness" | "safety";
export type QCItemStatus = "pass" | "fail" | "na";

export interface QCItem {
  id: string;
  criterionName: string;
  category: QCCategory;
  status: QCItemStatus;
  reworkNotes?: string;
  resolvedAt?: string;
  photoUrl?: string;
}

export interface QCInspection {
  id: string;
  workOrderId: string;
  vehiclePlate: string;
  vehicleModel: string;
  customerName: string;
  inspectorName: string;
  status: "passed" | "failed" | "in_rework";
  items: QCItem[];
  overallNotes?: string;
  certificateNumber?: string;
  approvedAt?: string;
  signatureDataUrl?: string;
  createdAt: string;
}
