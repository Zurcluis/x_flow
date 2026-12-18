import type { WorkOrder } from "@/domains/checkins/types";
import { CORE_SUPPLIERS } from "@/domains/materials/suppliers";

export type WorkOrderMaterialCategory = NonNullable<WorkOrder["materialCategory"]>;

export const WORK_ORDER_MATERIAL_CATEGORIES: ReadonlyArray<{
  value: WorkOrderMaterialCategory;
  label: string;
  shortLabel: string;
}> = [
  { value: "ppf_gloss", label: "PPF Transparente Brilho", shortLabel: "PPF Brilho" },
  { value: "ppf_matte", label: "PPF Mate / Acetinado", shortLabel: "PPF Mate" },
  { value: "color_ppf", label: "Color PPF", shortLabel: "Color PPF" },
  { value: "cast_vinyl", label: "Vinil Car Wrap", shortLabel: "Vinil" },
  { value: "chrome_delete", label: "Chrome Delete", shortLabel: "Chrome Delete" },
  { value: "detailing", label: "Detalhe / Cerâmico", shortLabel: "Detalhe" },
  { value: "tint", label: "Película de Vidros / Óticas", shortLabel: "Óticas / Tint" },
  { value: "other", label: "Outro", shortLabel: "Outro" },
];

export const VALID_WORK_ORDER_MATERIAL_CATEGORIES: readonly string[] =
  WORK_ORDER_MATERIAL_CATEGORIES.map((c) => c.value);

export const DEFAULT_SUPPLIER_OPTIONS: readonly string[] = [
  ...CORE_SUPPLIERS.map((s) => s.name),
  "Outro",
];

export function getMaterialCategoryLabel(
  category: WorkOrder["materialCategory"] | undefined,
  short = false
): string | null {
  if (!category) return null;
  const found = WORK_ORDER_MATERIAL_CATEGORIES.find((c) => c.value === category);
  if (!found) return null;
  return short ? found.shortLabel : found.label;
}

export function resolveWorkOrderFinancials(input: {
  agreedPriceWithVat?: number | null;
  estimatedCostManual?: number | null;
  quoteTotalWithVat?: number | null;
  quoteTaxableBase?: number | null;
  quoteEstimatedMargin?: number | null;
  depositPaidAmount?: number | null;
}): {
  estimatedTotalWithVat?: number;
  estimatedTaxableBase?: number;
  estimatedMarginAmount?: number;
  depositPaidAmount?: number;
} {
  const hasAgreed =
    input.agreedPriceWithVat !== null && input.agreedPriceWithVat !== undefined;
  const hasManualCost =
    input.estimatedCostManual !== null && input.estimatedCostManual !== undefined;
  const hasQuoteTotal =
    input.quoteTotalWithVat !== null && input.quoteTotalWithVat !== undefined;
  const hasQuoteBase =
    input.quoteTaxableBase !== null && input.quoteTaxableBase !== undefined;
  const hasQuoteMargin =
    input.quoteEstimatedMargin !== null && input.quoteEstimatedMargin !== undefined;

  const estimatedTotalWithVat = hasAgreed
    ? Number(input.agreedPriceWithVat)
    : hasQuoteTotal
      ? Number(input.quoteTotalWithVat)
      : undefined;

  const estimatedTaxableBase = hasAgreed
    ? Math.round((Number(input.agreedPriceWithVat) / 1.23) * 100) / 100
    : hasQuoteBase
      ? Number(input.quoteTaxableBase)
      : undefined;

  let estimatedMarginAmount: number | undefined;
  if (hasAgreed && hasManualCost) {
    estimatedMarginAmount =
      Math.round((Number(input.agreedPriceWithVat) - Number(input.estimatedCostManual)) * 100) /
      100;
  } else if (hasQuoteTotal && hasManualCost) {
    estimatedMarginAmount =
      Math.round((Number(input.quoteTotalWithVat) - Number(input.estimatedCostManual)) * 100) /
      100;
  } else if (hasQuoteMargin) {
    estimatedMarginAmount = Number(input.quoteEstimatedMargin);
  }

  const depositPaidAmount =
    input.depositPaidAmount !== null && input.depositPaidAmount !== undefined
      ? Number(input.depositPaidAmount)
      : undefined;

  return {
    estimatedTotalWithVat,
    estimatedTaxableBase,
    estimatedMarginAmount,
    depositPaidAmount,
  };
}

export function buildWorkOrderDeleteBlockMessage(deps: {
  invoices: number;
  deliveries: number;
  warranties: number;
}): string | null {
  const reasons: string[] = [];
  if (deps.invoices > 0) {
    reasons.push(`${deps.invoices} fatura${deps.invoices === 1 ? "" : "s"}`);
  }
  if (deps.deliveries > 0) {
    reasons.push(`${deps.deliveries} entrega${deps.deliveries === 1 ? "" : "s"}`);
  }
  if (deps.warranties > 0) {
    reasons.push(`${deps.warranties} garantia${deps.warranties === 1 ? "" : "s"}`);
  }
  if (reasons.length === 0) return null;
  return `Não é possível eliminar esta obra porque tem ${reasons.join(", ")} associada(s).`;
}
