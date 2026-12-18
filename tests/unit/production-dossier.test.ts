import { describe, expect, it } from "vitest";
import {
  buildWorkOrderDeleteBlockMessage,
  DEFAULT_SUPPLIER_OPTIONS,
  getMaterialCategoryLabel,
  resolveWorkOrderFinancials,
} from "@/domains/production/dossier";

describe("production dossier helpers", () => {
  it("lists the core X-Motion suppliers in default options", () => {
    expect(DEFAULT_SUPPLIER_OPTIONS).toContain("Carlike");
    expect(DEFAULT_SUPPLIER_OPTIONS).toContain("Tech PPF");
    expect(DEFAULT_SUPPLIER_OPTIONS).toContain("Spandex");
    expect(DEFAULT_SUPPLIER_OPTIONS).toContain("Sign Film");
  });

  it("returns readable material category labels", () => {
    expect(getMaterialCategoryLabel("cast_vinyl")).toBe("Vinil Car Wrap");
    expect(getMaterialCategoryLabel("cast_vinyl", true)).toBe("Vinil");
    expect(getMaterialCategoryLabel("ppf_gloss", true)).toBe("PPF Brilho");
    expect(getMaterialCategoryLabel(undefined)).toBeNull();
  });

  it("prioritizes agreed manual price and cost over quote values", () => {
    const manual = resolveWorkOrderFinancials({
      agreedPriceWithVat: 2460,
      estimatedCostManual: 900,
      quoteTotalWithVat: 2000,
      quoteTaxableBase: 1626.02,
      quoteEstimatedMargin: 700,
      depositPaidAmount: 500,
    });

    expect(manual.estimatedTotalWithVat).toBe(2460);
    expect(manual.estimatedTaxableBase).toBe(2000);
    expect(manual.estimatedMarginAmount).toBe(1560);
    expect(manual.depositPaidAmount).toBe(500);
  });

  it("falls back to quote values when manual price/cost are absent", () => {
    const fromQuote = resolveWorkOrderFinancials({
      agreedPriceWithVat: null,
      estimatedCostManual: null,
      quoteTotalWithVat: 3000,
      quoteTaxableBase: 2439.02,
      quoteEstimatedMargin: 1200,
      depositPaidAmount: 600,
    });

    expect(fromQuote.estimatedTotalWithVat).toBe(3000);
    expect(fromQuote.estimatedTaxableBase).toBe(2439.02);
    expect(fromQuote.estimatedMarginAmount).toBe(1200);
    expect(fromQuote.depositPaidAmount).toBe(600);
  });

  it("computes margin from quote total and manual cost when only cost is overridden", () => {
    const mixed = resolveWorkOrderFinancials({
      quoteTotalWithVat: 2500,
      estimatedCostManual: 800,
    });

    expect(mixed.estimatedTotalWithVat).toBe(2500);
    expect(mixed.estimatedMarginAmount).toBe(1700);
  });

  it("blocks deletion with clear pt-PT message when invoices, deliveries or warranties exist", () => {
    expect(
      buildWorkOrderDeleteBlockMessage({ invoices: 0, deliveries: 0, warranties: 0 })
    ).toBeNull();

    expect(
      buildWorkOrderDeleteBlockMessage({ invoices: 1, deliveries: 0, warranties: 0 })
    ).toBe("Não é possível eliminar esta obra porque tem 1 fatura associada(s).");

    expect(
      buildWorkOrderDeleteBlockMessage({ invoices: 1, deliveries: 2, warranties: 1 })
    ).toBe(
      "Não é possível eliminar esta obra porque tem 1 fatura, 2 entregas, 1 garantia associada(s)."
    );
  });
});
