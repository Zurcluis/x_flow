import { normalizePhoneForLookup } from "@/domains/crm/duplicate-detector";
import { workshopDateKey } from "@/domains/calendar/datetime";
import {
  getPortugalHolidayName,
  isPortugalHoliday,
  isSundayDay,
} from "@/domains/calendar/holidays-pt";
import type {
  LeadPlatform,
  LeadUrgencyWindow,
} from "./types";
import { LEAD_SERVICE_LABELS } from "./types";

const KNOWN_MAKES: ReadonlyArray<{ pattern: RegExp; canonical: string }> = [
  { pattern: /\b(mercedes[\s-]?benz|mercedes)\b/i, canonical: "Mercedes-Benz" },
  { pattern: /\b(land[\s-]?rover)\b/i, canonical: "Land Rover" },
  { pattern: /\b(range[\s-]?rover)\b/i, canonical: "Range Rover" },
  { pattern: /\b(aston[\s-]?martin)\b/i, canonical: "Aston Martin" },
  { pattern: /\b(alfa[\s-]?romeo)\b/i, canonical: "Alfa Romeo" },
  { pattern: /\b(leap[\s-]?motor)\b/i, canonical: "Leapmotor" },
  { pattern: /\b(porsche)\b/i, canonical: "Porsche" },
  { pattern: /\b(bmw)\b/i, canonical: "BMW" },
  { pattern: /\b(audi)\b/i, canonical: "Audi" },
  { pattern: /\b(tesla)\b/i, canonical: "Tesla" },
  { pattern: /\b(volkswagen|vw)\b/i, canonical: "Volkswagen" },
  { pattern: /\b(volvo)\b/i, canonical: "Volvo" },
  { pattern: /\b(ferrari)\b/i, canonical: "Ferrari" },
  { pattern: /\b(lamborghini)\b/i, canonical: "Lamborghini" },
  { pattern: /\b(maserati)\b/i, canonical: "Maserati" },
  { pattern: /\b(bentley)\b/i, canonical: "Bentley" },
  { pattern: /\b(jaguar)\b/i, canonical: "Jaguar" },
  { pattern: /\b(cupra)\b/i, canonical: "Cupra" },
  { pattern: /\b(seat)\b/i, canonical: "SEAT" },
  { pattern: /\b(skoda)\b/i, canonical: "Škoda" },
  { pattern: /\b(mini)\b/i, canonical: "MINI" },
  { pattern: /\b(ford)\b/i, canonical: "Ford" },
  { pattern: /\b(peugeot)\b/i, canonical: "Peugeot" },
  { pattern: /\b(renault)\b/i, canonical: "Renault" },
  { pattern: /\b(toyota)\b/i, canonical: "Toyota" },
  { pattern: /\b(honda)\b/i, canonical: "Honda" },
  { pattern: /\b(nissan)\b/i, canonical: "Nissan" },
  { pattern: /\b(mazda)\b/i, canonical: "Mazda" },
  { pattern: /\b(hyundai)\b/i, canonical: "Hyundai" },
  { pattern: /\b(kia)\b/i, canonical: "Kia" },
  { pattern: /\b(lexus)\b/i, canonical: "Lexus" },
  { pattern: /\b(polestar)\b/i, canonical: "Polestar" },
  { pattern: /\b(byd)\b/i, canonical: "BYD" },
  { pattern: /\b(ducati)\b/i, canonical: "Ducati" },
  { pattern: /\b(yamaha)\b/i, canonical: "Yamaha" },
  { pattern: /\b(kawasaki)\b/i, canonical: "Kawasaki" },
];

const PII_FIELD_KEYWORDS = [
  "name",
  "nome",
  "email",
  "mail",
  "phone",
  "tel",
  "telemovel",
  "contact",
  "nif",
  "morada",
  "address",
  "city",
  "cidade",
];

export interface ParsedVehicleInfo {
  make?: string;
  model?: string;
  year?: number;
}

export interface MetaFieldEntry {
  name?: string | null;
  values?: Array<string | null> | null;
}

export interface NormalizedMetaLeadFields {
  contactName: string;
  contactEmail?: string;
  contactPhone?: string;
  phoneNormalized?: string;
  vehicleText: string;
  vehicleMake?: string;
  vehicleModel?: string;
  vehicleYear?: number;
  serviceRequested: string;
  urgencyWindow: LeadUrgencyWindow;
  qualificationAnswers: Record<string, string | string[]>;
}

export function normalizePtPhone(raw: string | null | undefined): string {
  if (!raw) return "";
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }
  return normalizePhoneForLookup(digits);
}

export function formatWhatsAppDigits(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }
  if (!digits) return null;

  // Número nacional PT (9 dígitos começados por 9 ou 2) -> +351
  if (digits.length === 9 && (digits.startsWith("9") || digits.startsWith("2"))) {
    return `351${digits}`;
  }
  if (digits.startsWith("351") && digits.length === 12) {
    return digits;
  }
  if (digits.length >= 8 && digits.length <= 15) {
    return digits;
  }
  return null;
}

export function normalizeEmailValue(raw: string | null | undefined): string | undefined {
  const cleaned = (raw ?? "").trim().toLowerCase();
  if (!cleaned || !cleaned.includes("@")) return undefined;
  return cleaned;
}

export function normalizeLeadService(raw: string | null | undefined): string {
  const v = (raw ?? "").trim().toLowerCase();
  if (!v) return "advice";
  if (v === "color_ppf" || (v.includes("color") && v.includes("ppf"))) return "color_ppf";
  if (v === "car_wrap" || v.includes("wrap") || v.includes("vinil") || v.includes("alterar a cor")) {
    return "car_wrap";
  }
  if (v === "ppf" || v.includes("prote")) return "ppf";
  if (v === "chrome_delete" || v.includes("chrome")) return "chrome_delete";
  if (v === "motorcycle" || v.includes("mota") || v.includes("moto")) return "motorcycle";
  if (v === "details" || v.includes("otic") || v.includes("óptic")) return "details";
  if (v === "advice" || v.includes("aconsel")) return "advice";
  return v.slice(0, 50);
}

export function normalizeUrgencyWindow(raw: string | null | undefined): LeadUrgencyWindow {
  const v = (raw ?? "").trim().toLowerCase();
  if (!v) return "unknown";
  if (v === "este_mes" || v.includes("este m")) return "este_mes";
  if (v === "1_3_meses" || (v.includes("1") && v.includes("3"))) return "1_3_meses";
  if (v === "avaliar" || v.includes("avaliar") || v.includes("ver")) return "avaliar";
  return "unknown";
}

export function normalizeLeadPlatform(raw: string | null | undefined): LeadPlatform {
  const v = (raw ?? "").trim().toLowerCase();
  if (v === "fb" || v === "facebook") return "fb";
  if (v === "ig" || v === "instagram") return "ig";
  if (v === "web" || v === "website") return "web";
  if (v === "email" || v === "gmail") return "email";
  return "other";
}

export function parseVehicleText(rawText: string | null | undefined): ParsedVehicleInfo {
  const text = (rawText ?? "").trim();
  if (!text) return {};

  const maxYear = new Date().getUTCFullYear() + 2;
  let year: number | undefined;
  const yearMatches = text.match(/\b(19\d{2}|20\d{2})\b/g) ?? text.match(/(?:19|20)\d{2}/g);
  if (yearMatches) {
    for (const candidate of yearMatches) {
      const n = Number(candidate);
      if (n >= 1950 && n <= maxYear) {
        year = n;
        break;
      }
    }
  }

  let make: string | undefined;
  let remainder = text;

  for (const entry of KNOWN_MAKES) {
    const match = remainder.match(entry.pattern);
    if (match) {
      make = entry.canonical;
      remainder = remainder.replace(entry.pattern, " ");
      break;
    }
  }

  // Limpar frase conversacional comum se existir (ex.: "Bom dia! Quanto e preciso para alterar a cor em A7 de 2016.")
  remainder = remainder
    .replace(/\b(bom dia|boa tarde|boa noite|ol[aá]|obrigad[oa]|quanto|custa|[ée] preciso|para|alterar a cor|em|numa?|num|ano|de|do|da)\b/gi, " ")
    .replace(/\b\d{1,2}\/\d{4}\b/g, " ");

  if (year !== undefined) {
    remainder = remainder.replace(new RegExp(String(year), "g"), " ");
  }

  remainder = remainder
    .replace(/[!?,.;:()[\]{}]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Caso especial sem marca explícita mas com texto curto limpo (ex. "Model 3")
  if (!make && remainder) {
    const tokens = remainder.split(" ");
    if (tokens.length >= 2 && tokens.length <= 4 && text.length <= 45) {
      make = tokens[0];
      const modelTokens = tokens.slice(1).join(" ").trim();
      return {
        make,
        model: modelTokens || undefined,
        year,
      };
    }
  }

  const model = remainder ? remainder.slice(0, 80) : undefined;
  return {
    make,
    model,
    year,
  };
}

export function normalizeMetaFieldData(
  fieldData: MetaFieldEntry[] | null | undefined
): NormalizedMetaLeadFields {
  let fullName = "";
  let firstName = "";
  let lastName = "";
  let emailRaw = "";
  let phoneRaw = "";
  let vehicleText = "";
  let serviceRaw = "";
  let urgencyRaw = "";
  const qualificationAnswers: Record<string, string | string[]> = {};

  for (const item of fieldData ?? []) {
    const rawKey = (item.name ?? "").trim();
    const key = rawKey.toLowerCase();
    const values = (item.values ?? []).filter((v): v is string => typeof v === "string" && v.trim().length > 0);
    const val = values[0]?.trim() ?? "";
    if (!key || !val) continue;

    if (key === "full_name" || key === "nome_completo" || key === "nome") {
      fullName = val;
    } else if (key === "first_name" || key === "primeiro_nome") {
      firstName = val;
    } else if (key === "last_name" || key === "ultimo_nome" || key === "apelido") {
      lastName = val;
    } else if (key.includes("email") || key.includes("e-mail")) {
      emailRaw = val;
    } else if (key.includes("phone") || key.includes("tel") || key.includes("telem")) {
      phoneRaw = val;
    } else if (key.includes("veiculo") || key.includes("vehicle") || key.includes("viatura") || key.includes("carro")) {
      vehicleText = val;
    } else if (key.includes("servico") || key.includes("service")) {
      serviceRaw = val;
    } else if (key.includes("prazo") || key.includes("quando") || key.includes("timeline")) {
      urgencyRaw = val;
    }

    const isPii = PII_FIELD_KEYWORDS.some((p) => key.includes(p));
    if (!isPii) {
      qualificationAnswers[rawKey] = values.length > 1 ? values : val;
    }
  }

  const contactName =
    fullName ||
    [firstName, lastName].filter(Boolean).join(" ").trim() ||
    emailRaw ||
    phoneRaw ||
    "Lead Meta Ads";

  const contactEmail = normalizeEmailValue(emailRaw);
  const contactPhone = phoneRaw ? phoneRaw.slice(0, 40) : undefined;
  const phoneNormalized = normalizePtPhone(contactPhone) || undefined;
  const parsedVehicle = parseVehicleText(vehicleText);

  return {
    contactName: contactName.slice(0, 160),
    contactEmail,
    contactPhone,
    phoneNormalized,
    vehicleText: vehicleText.slice(0, 200),
    vehicleMake: parsedVehicle.make,
    vehicleModel: parsedVehicle.model,
    vehicleYear: parsedVehicle.year,
    serviceRequested: normalizeLeadService(serviceRaw),
    urgencyWindow: normalizeUrgencyWindow(urgencyRaw),
    qualificationAnswers,
  };
}

export function computeLeadPriorityScore(input: {
  urgencyWindow: LeadUrgencyWindow;
  serviceRequested: string;
  hasPhone: boolean;
  vehicleText: string;
}): number {
  let score = 25;

  if (input.urgencyWindow === "este_mes") score += 30;
  else if (input.urgencyWindow === "1_3_meses") score += 20;
  else if (input.urgencyWindow === "avaliar") score += 5;
  else score += 10;

  if (input.serviceRequested === "ppf" || input.serviceRequested === "color_ppf") {
    score += 18;
  } else if (input.serviceRequested === "car_wrap") {
    score += 15;
  } else if (input.serviceRequested === "chrome_delete" || input.serviceRequested === "motorcycle") {
    score += 10;
  } else {
    score += 6;
  }

  if (input.hasPhone) score += 15;
  if (input.vehicleText.trim().length >= 3) score += 12;

  return Math.max(0, Math.min(100, score));
}

function extractColorFinishAnswer(
  answers?: Record<string, string | string[]> | null
): string | undefined {
  if (!answers) return undefined;
  for (const [rawKey, rawVal] of Object.entries(answers)) {
    const key = rawKey.trim().toLowerCase();
    if (
      key.includes("cor") ||
      key.includes("color") ||
      key.includes("acabamento") ||
      key.includes("finish")
    ) {
      const val = Array.isArray(rawVal) ? rawVal.join(", ").trim() : String(rawVal ?? "").trim();
      if (val) return val;
    }
  }
  return undefined;
}

export function getLisbonTimeGreeting(
  now: Date = new Date(),
  contactName?: string | null
): string {
  const hourStr = new Intl.DateTimeFormat("pt-PT", {
    timeZone: "Europe/Lisbon",
    hour: "2-digit",
    hour12: false,
  }).format(now);
  const hour = Number.parseInt(hourStr, 10);
  const period =
    Number.isFinite(hour) && hour >= 5 && hour < 12
      ? "bom dia"
      : Number.isFinite(hour) && hour >= 12 && hour < 20
      ? "boa tarde"
      : "boa noite";
  const firstName = contactName?.trim().split(/\s+/)[0] || "";
  if (firstName && !firstName.includes("@")) {
    return `Olá ${firstName}, ${period}`;
  }
  return `Olá, ${period}`;
}

export type WhatsAppLeadTemplateType =
  | "initial"
  | "followup_photos"
  | "followup_quote";

export function resolveDefaultWhatsAppTemplate(
  status?: string | null
): WhatsAppLeadTemplateType {
  if (status === "quoted") return "followup_quote";
  if (status === "contacted" || status === "contacted_phone") return "followup_photos";
  return "initial";
}

export function buildWhatsAppLeadReplyMessage(input: {
  contactName: string;
  vehicleText?: string | null;
  serviceRequested?: string | null;
  urgencyWindow?: LeadUrgencyWindow;
  qualificationAnswers?: Record<string, string | string[]> | null;
  template?: WhatsAppLeadTemplateType;
  now?: Date;
}): string {
  const greeting = getLisbonTimeGreeting(input.now);
  const template = input.template ?? "initial";
  const vehicleClean = input.vehicleText?.trim() || "";

  if (template === "followup_photos") {
    const vehicleRef = vehicleClean ? `do seu ${vehicleClean}` : "da sua viatura";
    return `${greeting}, daqui é a equipa da X-Motion em Barcelos. Como não chegámos a receber as fotos ${vehicleRef}, ficámos só a confirmar se ainda procura orçamento ou se prefere ver mais tarde.`;
  }

  if (template === "followup_quote") {
    const vehicleRef = vehicleClean ? `para o seu ${vehicleClean}` : "que enviámos";
    return `${greeting}, daqui é a equipa da X-Motion em Barcelos. Só para confirmar se recebeu bem o orçamento ${vehicleRef} e se ficou com alguma dúvida sobre o material, prazos ou disponibilidade.`;
  }

  const initialGreeting = getLisbonTimeGreeting(input.now, input.contactName);
  const serviceLabel =
    LEAD_SERVICE_LABELS[input.serviceRequested ?? ""] ??
    input.serviceRequested ??
    "proteção e personalização";
  const vehiclePart = vehicleClean ? ` para o seu ${vehicleClean}` : "";
  const colorFinish = extractColorFinishAnswer(input.qualificationAnswers);
  const askPart = colorFinish
    ? `Para prepararmos um orçamento em ${colorFinish}, pode enviar umas fotos da viatura?`
    : "Para prepararmos um orçamento, pode indicar-nos que cor ou acabamento procura e enviar umas fotos da viatura?";

  return `${initialGreeting}, daqui é a equipa da X-Motion em Barcelos. Recebemos o seu pedido sobre ${serviceLabel}${vehiclePart}. ${askPart}`;
}

export function buildWhatsAppLeadReplyUrl(input: {
  phone?: string | null;
  contactName: string;
  vehicleText?: string | null;
  serviceRequested?: string | null;
  urgencyWindow?: LeadUrgencyWindow;
  qualificationAnswers?: Record<string, string | string[]> | null;
  customMessage?: string | null;
  now?: Date;
}): string | null {
  const digits = formatWhatsAppDigits(input.phone);
  if (!digits) return null;

  const message =
    input.customMessage?.trim() ||
    buildWhatsAppLeadReplyMessage({
      contactName: input.contactName,
      vehicleText: input.vehicleText,
      serviceRequested: input.serviceRequested,
      urgencyWindow: input.urgencyWindow,
      qualificationAnswers: input.qualificationAnswers,
      now: input.now,
    });

  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildGmailComposeUrl(input: {
  email?: string | null;
  subject: string;
  body: string;
}): string | null {
  const cleanEmail = normalizeEmailValue(input.email);
  if (!cleanEmail) return null;

  const params = new URLSearchParams({
    view: "cm",
    fs: "1",
    authuser: "xmotionwrap@gmail.com",
    to: cleanEmail,
    su: input.subject,
    body: input.body,
  });

  return `https://mail.google.com/mail/?${params.toString()}`;
}

export function buildEmailLeadReply(input: {
  email?: string | null;
  contactName: string;
  vehicleText?: string | null;
  serviceRequested?: string | null;
  qualificationAnswers?: Record<string, string | string[]> | null;
  now?: Date;
}): { subject: string; body: string; mailtoUrl: string | null; gmailUrl: string | null } {
  const greeting = `${getLisbonTimeGreeting(input.now)},`;
  const serviceLabel =
    LEAD_SERVICE_LABELS[input.serviceRequested ?? ""] ??
    input.serviceRequested ??
    "proteção e personalização";
  const vehicleClean = input.vehicleText?.trim() || "";
  const vehiclePart = vehicleClean ? ` para o seu ${vehicleClean}` : "";
  const colorFinish = extractColorFinishAnswer(input.qualificationAnswers);

  const subject = [
    "X-Motion Barcelos — Orçamento",
    serviceLabel,
    vehicleClean || undefined,
  ]
    .filter(Boolean)
    .join(" ");

  const askLine = colorFinish
    ? `Tentámos contactar por WhatsApp, mas deixamos aqui também o nosso contacto direto. Para prepararmos um orçamento rigoroso em ${colorFinish}, pode responder a este email com algumas fotos da viatura (ou contactar-nos pelo +351 937 360 653)?`
    : "Tentámos contactar por WhatsApp, mas deixamos aqui também o nosso contacto direto. Para prepararmos um orçamento rigoroso, pode responder a este email a indicar que cor ou acabamento procura e enviar algumas fotos da viatura (ou contactar-nos pelo +351 937 360 653)?";

  const body = `${greeting}\n\nDaqui é a equipa da X-Motion em Barcelos. Recebemos o seu pedido sobre ${serviceLabel}${vehiclePart}.\n\n${askLine}\n\nCom os melhores cumprimentos,\nEquipa X-Motion · Barcelos`;

  const cleanEmail = normalizeEmailValue(input.email);
  const mailtoUrl = cleanEmail
    ? `mailto:${cleanEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    : null;
  const gmailUrl = buildGmailComposeUrl({ email: cleanEmail, subject, body });

  return { subject, body, mailtoUrl, gmailUrl };
}

export function makeLeadReference(
  channel: "meta_lead_ad" | "website" | "instagram_dm" | "gmail" | "whatsapp" | "manual",
  seedId: string
): string {
  const year = new Date().getUTCFullYear();
  const short = seedId.replace(/[^a-zA-Z0-9]/g, "").slice(-8).toUpperCase().padStart(6, "0");
  const prefix =
    channel === "meta_lead_ad"
      ? "META"
      : channel === "website"
      ? "WEB"
      : channel === "instagram_dm"
      ? "IG"
      : channel === "gmail"
      ? "MAIL"
      : channel === "whatsapp"
      ? "WAPP"
      : "MAN";
  return `${prefix}-${year}-${short}`;
}

export function getNonWorkingDayLabel(date = new Date()): string | null {
  const key = workshopDateKey(date);
  if (isSundayDay(key)) return "Domingo — sem SLA de resposta";
  const holiday = getPortugalHolidayName(key);
  if (holiday) return `Feriado (${holiday}) — SLA pausado`;
  return null;
}

/**
 * Calcula se o SLA de primeira resposta (por omissão 2h) foi ultrapassado,
 * ignorando domingos e feriados portugueses (em Europe/Lisbon).
 */
export function isLeadSlaOverdue(
  leadCreatedAt: string | Date,
  now = new Date(),
  thresholdMs = 2 * 60 * 60 * 1000
): boolean {
  const start = leadCreatedAt instanceof Date ? leadCreatedAt : new Date(leadCreatedAt);
  const startMs = start.getTime();
  const endMs = now.getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return false;
  }

  // Avançar dia a dia (UTC civil aproximado via workshopDateKey em passos de 1h ou bloco diário)
  // Para janelas curtas de SLA (2h), somar apenas os blocos horários dentro de dias úteis.
  const HOUR_MS = 60 * 60 * 1000;
  let workingMs = 0;
  let cursor = startMs;

  while (cursor < endMs) {
    const next = Math.min(endMs, cursor + HOUR_MS);
    const midKey = workshopDateKey(new Date(cursor + (next - cursor) / 2));
    if (!isSundayDay(midKey) && !isPortugalHoliday(midKey)) {
      workingMs += next - cursor;
      if (workingMs > thresholdMs) return true;
    }
    cursor = next;
  }

  return workingMs > thresholdMs;
}
