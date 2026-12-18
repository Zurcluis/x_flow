export type LeadSourceChannel =
  | "meta_lead_ad"
  | "website"
  | "instagram_dm"
  | "gmail"
  | "whatsapp"
  | "manual";

export type LeadStatus =
  | "new"
  | "contacted"
  | "contacted_phone"
  | "qualified"
  | "quoted"
  | "won"
  | "lost"
  | "spam"
  | "duplicate";

export type LeadUrgencyWindow = "este_mes" | "1_3_meses" | "avaliar" | "unknown";

export type LeadPlatform = "fb" | "ig" | "web" | "email" | "other";

export type LeadActivityType =
  | "created"
  | "status_changed"
  | "whatsapp_opened"
  | "whatsapp_sent"
  | "whatsapp_received"
  | "note_added"
  | "converted_customer"
  | "converted_quote"
  | "synced";

export interface LeadSourceItem {
  id: string;
  organizationId: string;
  provider: "meta_lead_ads" | "website" | "inbox" | "whatsapp_cloud";
  externalSourceId: string;
  displayName: string;
  pageId?: string;
  status: "active" | "paused" | "error";
  lastSyncedAt?: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LeadCustomerMatch {
  customerId: string;
  customerName: string;
  matchedBy: "phone" | "email";
}

export interface LeadQuoteSummary {
  id: string;
  quoteNumber: string;
  status: string;
  publicToken: string;
  customerId: string;
  customerName: string;
  vehicleId: string;
  vehicleLabel: string;
  totalWithVat?: number;
  createdAt: string;
}

export interface LeadItem {
  id: string;
  organizationId: string;
  reference: string;
  sourceChannel: LeadSourceChannel;
  externalLeadId: string;
  leadSourceId?: string;
  websiteLeadId?: string;
  inboxThreadId?: string;
  platform?: LeadPlatform;
  campaignName?: string;
  adsetName?: string;
  adId?: string;
  adName?: string;
  formId?: string;
  formName?: string;
  vehicleText: string;
  vehicleMake?: string;
  vehicleModel?: string;
  vehicleYear?: number;
  serviceRequested: string;
  urgencyWindow: LeadUrgencyWindow;
  qualificationAnswers: Record<string, string | string[]>;
  contactName: string;
  contactEmail?: string;
  contactPhone?: string;
  phoneNormalized?: string;
  message?: string;
  status: LeadStatus;
  priorityScore: number;
  firstResponseAt?: string;
  lostReason?: string;
  notes?: string;
  assignedProfileId?: string;
  convertedCustomerId?: string;
  convertedVehicleId?: string;
  convertedQuoteId?: string;
  leadCreatedAt: string;
  createdAt: string;
  updatedAt: string;
  matchedCustomer?: LeadCustomerMatch;
  linkedQuotes?: LeadQuoteSummary[];
}

export interface LeadActivityItem {
  id: string;
  organizationId: string;
  leadId: string;
  actorProfileId?: string;
  actorName?: string;
  activityType: LeadActivityType;
  summary: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export type WhatsappMessageDirection = "inbound" | "outbound";
export type WhatsappMessageStatus =
  | "received"
  | "sent"
  | "delivered"
  | "read"
  | "failed";

export interface LeadWhatsappMessageItem {
  id: string;
  organizationId: string;
  leadId: string;
  waMessageId?: string;
  phoneNumberId?: string;
  waContactPhone: string;
  direction: WhatsappMessageDirection;
  messageType: string;
  body: string;
  status: WhatsappMessageStatus;
  errorMessage?: string;
  sentByProfileId?: string;
  messageTimestamp: string;
  createdAt: string;
  updatedAt: string;
}

export interface WhatsappCloudConfigStatus {
  configured: boolean;
  phoneNumberId?: string;
  wabaId?: string;
  displayPhoneNumber?: string;
}

export interface LeadSyncReport {
  ok: boolean;
  provider: "meta_graph" | "composio" | "none";
  formsChecked: number;
  leadsFetched: number;
  leadsInserted: number;
  leadsUpdated: number;
  errors: string[];
  syncedAt: string;
}

export interface LeadSummaryMetrics {
  total: number;
  newCount: number;
  slaAlertCount: number;
  urgentThisMonthCount: number;
  activePipelineCount: number;
  wonCount: number;
}

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  new: "Nova",
  contacted: "Contactada",
  contacted_phone: "Contactada por telefone",
  qualified: "Qualificada",
  quoted: "Orçamentada",
  won: "Adjudicada",
  lost: "Perdida",
  spam: "Spam",
  duplicate: "Duplicada",
};

export const LEAD_CHANNEL_LABELS: Record<LeadSourceChannel, string> = {
  meta_lead_ad: "Meta Ads",
  website: "Site",
  instagram_dm: "Instagram DM",
  gmail: "Email",
  whatsapp: "WhatsApp",
  manual: "Manual",
};

export const LEAD_URGENCY_LABELS: Record<LeadUrgencyWindow, string> = {
  este_mes: "Este mês",
  "1_3_meses": "1–3 meses",
  avaliar: "Ainda a avaliar",
  unknown: "Por definir",
};

export const LEAD_SERVICE_LABELS: Record<string, string> = {
  advice: "Aconselhamento",
  ppf: "PPF",
  color_ppf: "Color PPF",
  car_wrap: "Car Wrap",
  chrome_delete: "Chrome Delete",
  details: "Detalhes & Óticas",
  peliculas_solares: "Películas Solares",
  vinil_interiores: "Vinil de Interiores",
  motorcycle: "Mota",
  comunicacao_visual: "Comunicação Visual",
  decoracao_interiores: "Decoração de Interiores",
};

export const DEFAULT_META_LEAD_FORMS: ReadonlyArray<{
  formId: string;
  displayName: string;
  pageId: string;
}> = [
  {
    formId: "1507085984617694",
    displayName: "XMOTION_FORM_ORCAMENTO_V3",
    pageId: "114610198384425",
  },
  {
    formId: "1820704309238306",
    displayName: "XMOTION_FORM_ORCAMENTO_V2",
    pageId: "114610198384425",
  },
  {
    formId: "1146353648393045",
    displayName: "XMOTION_FORM_ORCAMENTO_V1",
    pageId: "114610198384425",
  },
];
