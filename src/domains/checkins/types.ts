export type PhotoAngle =
  | "front"
  | "left_side"
  | "right_side"
  | "rear"
  | "roof"
  | "odometer"
  | "damage_detail";

export type DamageType =
  | "stone_chip"
  | "scratch"
  | "dent"
  | "repainted"
  | "swirls"
  | "wear";

export type DamageSeverity = "minor" | "moderate" | "severe";
export type FuelLevel = "empty" | "quarter" | "half" | "three_quarters" | "full";

export interface CheckinPhoto {
  id: string;
  photoUrl: string;
  angle: PhotoAngle;
  label: string;
  isMandatory: boolean;
  createdAt: string;
}

export interface CheckinDamage {
  id: string;
  posX: number; // 0 to 100 percentage on the photo where it was marked
  posY: number; // 0 to 100 percentage on the photo where it was marked
  bodyPart: string;
  type: DamageType;
  severity: DamageSeverity;
  notes: string;
  photoId?: string;
  photoUrl?: string;
}

export interface CheckinBelonging {
  id: string;
  itemName: string;
  isPresent: boolean;
  notes?: string;
}

export interface Checkin {
  id: string;
  organizationId: string;
  appointmentId?: string;
  quoteId?: string;
  vehicleId: string;
  vehiclePlate: string;
  vehicleModel: string;
  vehicleYear: number;
  vehicleColor: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  type: "entry" | "exit";
  mileage: number;
  fuelLevel: FuelLevel;
  hasRoofPhoto: boolean; // MANDATÓRIO: Regra inegociável
  cleanlinessStatus: "clean" | "dusty" | "dirty" | "needs_decontamination";
  damages: CheckinDamage[];
  photos: CheckinPhoto[];
  /** Contagens usadas em listagens para evitar carregar data URLs completos. */
  photoCount?: number;
  damageCount?: number;
  belongings: CheckinBelonging[];
  status: "draft" | "completed" | "signed";
  technicianName: string;
  signedByName?: string;
  signatureDataUrl?: string;
  /** Presente em listagens para saber se há assinatura sem carregar a data URL. */
  hasSignature?: boolean;
  token: string; // Token público seguro para envio de relatório por WhatsApp
  createdAt: string;
  completedAt?: string;
}

export interface WorkOrder {
  id: string;
  organizationId: string;
  workOrderNumber: string; // ex: OT-2026-042
  vehicleId: string;
  vehiclePlate: string;
  vehicleModel: string;
  customerId: string;
  customerName: string;
  checkinId: string;
  status: "draft" | "in_progress" | "waiting_parts" | "quality_control" | "completed";
  serviceTitle: string;
  primaryTechnicianName: string;
  progressPercentage: number;
  estimatedHours: number;
  actualHoursSpent: number;
  startedAt: string;
  completedAt?: string;
  quoteId?: string;
  primaryTechnicianId?: string;
  materialCategory?:
    | "ppf_gloss"
    | "ppf_matte"
    | "color_ppf"
    | "cast_vinyl"
    | "chrome_delete"
    | "detailing"
    | "tint"
    | "other";
  supplierName?: string;
  workDoneSummary?: string;
  internalNotes?: string;
  agreedPriceWithVat?: number;
  estimatedCostManual?: number;
  estimatedTotalWithVat?: number;
  estimatedTaxableBase?: number;
  estimatedMarginAmount?: number;
  depositPaidAmount?: number;
}
