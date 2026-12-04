import {
  todayWorkshopDateKey,
  workshopDateKey,
} from "@/domains/calendar/datetime";
import type { Invoice, PaymentStatus, RecurringRule, Transaction } from "./types";

const DATE_FORMATTER = new Intl.DateTimeFormat("pt-PT", {
  timeZone: "Europe/Lisbon",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

function parseDate(value: string): Date | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(`${value}T12:00:00Z`);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatInvoiceDate(value?: string | null): string {
  if (!value) return "Data indisponível";
  const date = parseDate(value);
  return date ? DATE_FORMATTER.format(date) : "Data indisponível";
}

export function invoiceMonthKey(value: string): string {
  const date = parseDate(value);
  return date ? workshopDateKey(date).slice(0, 7) : "";
}

export function currentInvoiceMonthKey(now = new Date()): string {
  return workshopDateKey(now).slice(0, 7);
}

export function isInvoiceOverdue(
  invoice: Pick<Invoice, "paymentStatus" | "dueAt">,
  today = todayWorkshopDateKey()
): boolean {
  return invoice.paymentStatus === "pending" && invoice.dueAt.slice(0, 10) < today;
}

export function effectiveInvoiceStatus(
  invoice: Pick<Invoice, "paymentStatus" | "dueAt">,
  today = todayWorkshopDateKey()
): PaymentStatus {
  return isInvoiceOverdue(invoice, today) ? "overdue" : invoice.paymentStatus;
}

export function isInvoiceOpenOverdue(
  invoice: Pick<Invoice, "paymentStatus" | "dueAt">,
  today = todayWorkshopDateKey()
): boolean {
  if (invoice.paymentStatus === "paid" || invoice.paymentStatus === "cancelled") {
    return false;
  }
  if (!invoice.dueAt) {
    return invoice.paymentStatus === "overdue";
  }
  return invoice.paymentStatus === "overdue" || isInvoiceOverdue(invoice, today);
}

export interface InvoiceReceivables {
  pendingToCome: { total: number; count: number };
  overdue: { total: number; count: number };
  receivable: { total: number; count: number };
}

export function buildInvoiceReceivables(
  invoices: Array<Pick<Invoice, "paymentStatus" | "dueAt" | "totalAmount">>,
  today = todayWorkshopDateKey()
): InvoiceReceivables {
  const round = (value: number) => Math.round(value * 100) / 100;
  let pendingTotal = 0;
  let pendingCount = 0;
  let overdueTotal = 0;
  let overdueCount = 0;
  for (const invoice of invoices) {
    if (invoice.paymentStatus === "paid" || invoice.paymentStatus === "cancelled") {
      continue;
    }
    if (isInvoiceOpenOverdue(invoice, today)) {
      overdueTotal += invoice.totalAmount;
      overdueCount += 1;
    } else {
      pendingTotal += invoice.totalAmount;
      pendingCount += 1;
    }
  }
  const pendingRounded = round(pendingTotal);
  const overdueRounded = round(overdueTotal);
  return {
    pendingToCome: { total: pendingRounded, count: pendingCount },
    overdue: { total: overdueRounded, count: overdueCount },
    receivable: {
      total: round(pendingRounded + overdueRounded),
      count: pendingCount + overdueCount,
    },
  };
}

export interface CashPosition {
  cashNow: number;
  withReceivables: number;
  afterFixedCosts: number;
}

export function buildCashPosition(input: {
  cashNow: number;
  receivableTotal: number;
  remainingFixedCosts: number;
}): CashPosition {
  const round = (value: number) => Math.round(value * 100) / 100;
  const cashNow = round(input.cashNow);
  const withReceivables = round(cashNow + input.receivableTotal);
  return {
    cashNow,
    withReceivables,
    afterFixedCosts: round(withReceivables - input.remainingFixedCosts),
  };
}

export interface RecurringFixedCostRule {
  id: string;
  amount: number;
  frequency: RecurringRule["frequency"];
  startsAt: string;
  endsAt?: string | null;
}

function civilMonthIndex(dateKey: string): number | null {
  const match = /^(\d{4})-(\d{2})-\d{2}/.exec(dateKey);
  if (!match) return null;
  return Number(match[1]) * 12 + (Number(match[2]) - 1);
}

export function remainingFixedCostsThisMonth(
  rules: RecurringFixedCostRule[],
  postedPeriodKeys: Iterable<string>,
  todayKey = todayWorkshopDateKey()
): number {
  const currentIndex = civilMonthIndex(todayKey);
  if (currentIndex === null) return 0;
  const currentPeriodKey = todayKey.slice(0, 7);
  const posted = new Set(postedPeriodKeys);
  let total = 0;
  for (const rule of rules) {
    const startIndex = civilMonthIndex(rule.startsAt);
    if (startIndex === null || currentIndex < startIndex) continue;
    const endIndex = rule.endsAt ? civilMonthIndex(rule.endsAt) : currentIndex;
    if (endIndex === null || currentIndex > endIndex) continue;
    const step =
      rule.frequency === "yearly" ? 12 : rule.frequency === "quarterly" ? 3 : 1;
    if ((currentIndex - startIndex) % step !== 0) continue;
    if (posted.has(`${rule.id}:${currentPeriodKey}`)) continue;
    total += Number(rule.amount) || 0;
  }
  return Math.round(total * 100) / 100;
}

export interface InvoiceTotalsIntegrity {
  linesNet: number;
  linesMatchSubtotal: boolean;
  subtotalPlusVat: number;
  totalMatches: boolean;
  isConsistent: boolean;
}

export function invoiceTotalsIntegrity(invoice: Invoice): InvoiceTotalsIntegrity {
  const linesNet = Math.round(
    invoice.lines.reduce((acc, line) => acc + line.lineTotal, 0) * 100
  ) / 100;
  const subtotal = Math.round(invoice.subtotal * 100) / 100;
  const subtotalPlusVat =
    Math.round((invoice.subtotal + invoice.vatAmount) * 100) / 100;
  const total = Math.round(invoice.totalAmount * 100) / 100;
  const linesMatchSubtotal = invoice.lines.length === 0 || Math.abs(linesNet - subtotal) < 0.01;
  const totalMatches = Math.abs(subtotalPlusVat - total) < 0.01;
  return {
    linesNet,
    linesMatchSubtotal,
    subtotalPlusVat,
    totalMatches,
    isConsistent: linesMatchSubtotal && totalMatches,
  };
}

export function monthlyAmountFor(
  amount: number,
  frequency: RecurringRule["frequency"]
): number {
  const factor =
    frequency === "yearly" ? 1 / 12 : frequency === "quarterly" ? 1 / 3 : 1;
  return Math.round(amount * factor * 100) / 100;
}

export function includedVatFromGross(grossAmount: number, vatRate: number): number {
  if (!Number.isFinite(grossAmount) || grossAmount <= 0) return 0;
  if (!Number.isFinite(vatRate) || vatRate <= 0) return 0;
  const net = grossAmount / (1 + vatRate / 100);
  return Math.round((grossAmount - net) * 100) / 100;
}

export function inferServiceCategoryFromTitle(title?: string | null): string {
  const value = (title ?? "").toLowerCase();
  if (!value) return "";
  if (value.includes("chrome delete")) return "Chrome Delete";
  if (value.includes("ppf")) return "PPF";
  if (value.includes("wrap")) return "Car Wrap";
  if (value.includes("cerâmica") || value.includes("ceramica")) return "Proteção Cerâmica";
  if (value.includes("detailing") || value.includes("polimento")) return "Detailing & Polimento";
  if (value.includes("película") || value.includes("pelicula") || value.includes("vidro")) {
    return "Película Solar / Vidros";
  }
  if (value.includes("higienização") || value.includes("higienizacao")) {
    return "Higienização Interior";
  }
  if (value.includes("comunicação") || value.includes("comunicacao") || value.includes("frota")) {
    return "Comunicação Visual";
  }
  if (
    value.includes("decoração") ||
    value.includes("decoracao") ||
    value.includes("interiores")
  ) {
    return "Decoração de Interiores";
  }
  return "Outro Serviço";
}

export function buildTransactionsCsv(
  rows: Array<{
    occurredAt: string;
    type: string;
    description?: string;
    serviceCategory?: string;
    jobTitle?: string;
    customerName?: string;
    vehicleLabel?: string;
    categoryName?: string;
    bankAccountName?: string;
    transferToAccountName?: string;
    paymentMethod: string;
    reference?: string;
    amount: number;
    vatAmount: number;
    sourceType: string;
  }>
): string {
  const escape = (v: string | number | undefined | null) => {
    const s = String(v ?? "");
    return `"${s.replaceAll('"', '""')}"`;
  };
  const header = [
    "Data",
    "Tipo",
    "Descrição",
    "Serviço",
    "Trabalho",
    "Cliente",
    "Viatura",
    "Categoria",
    "Conta",
    "Conta Destino",
    "Método",
    "Referência",
    "Valor (€)",
    "IVA (€)",
    "Origem",
  ].join(";");

  const lines = rows.map((r) =>
    [
      escape(formatInvoiceDate(r.occurredAt)),
      escape(r.type === "income" ? "Entrada" : r.type === "expense" ? "Saída" : "Transferência"),
      escape(r.description ?? r.jobTitle ?? r.categoryName ?? "Movimento"),
      escape(r.serviceCategory ?? ""),
      escape(r.jobTitle ?? ""),
      escape(r.customerName ?? ""),
      escape(r.vehicleLabel ?? ""),
      escape(r.categoryName ?? ""),
      escape(r.bankAccountName ?? ""),
      escape(r.transferToAccountName ?? ""),
      escape(r.paymentMethod),
      escape(r.reference ?? ""),
      r.amount.toFixed(2).replace(".", ","),
      r.vatAmount.toFixed(2).replace(".", ","),
      escape(r.sourceType),
    ].join(";")
  );

  return "\uFEFF" + [header, ...lines].join("\r\n");
}

export type MovementReverseState = "reversible" | "reversed" | "reversal";

export function movementReverseState(
  transaction: Pick<Transaction, "isReversed" | "reversalOfId">
): MovementReverseState {
  if (transaction.reversalOfId) return "reversal";
  if (transaction.isReversed) return "reversed";
  return "reversible";
}

export function canEditMovementMetadata(
  transaction: Pick<Transaction, "sourceType" | "reversalOfId" | "isReversed">
): boolean {
  return (
    transaction.sourceType === "manual" &&
    !transaction.reversalOfId &&
    !transaction.isReversed
  );
}
