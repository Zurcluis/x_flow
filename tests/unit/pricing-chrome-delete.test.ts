import { describe, expect, it } from "vitest";
import {
  CHROME_DELETE_ITEMS,
  chromeDeleteLineFinances,
  chromeDeletePriceTableRow,
  chromeDeleteTotals,
} from "@/domains/pricing/chrome-delete";
import {
  ALL_SERVICE_PRESETS,
  CHROME_DELETE_SERVICE_PRESETS,
  calculateQuickLine,
  createQuickLineFromPreset,
} from "@/domains/pricing/quick-calculator";

describe("tabela de preços Chrome Delete", () => {
  it("soma 410 € e aplica a comissão de 20% (82 € / 328 €)", () => {
    const totals = chromeDeleteTotals();
    expect(totals.totalEur).toBe(410);
    expect(totals.commissionEur).toBe(82);
    expect(totals.netEur).toBe(328);
  });

  it("calcula comissão e líquido por linha", () => {
    expect(chromeDeleteLineFinances(150)).toEqual({
      priceEur: 150,
      commissionEur: 30,
      netEur: 120,
    });
    expect(chromeDeletePriceTableRow(CHROME_DELETE_ITEMS[0])).toMatchObject({
      id: "frisos-janelas",
      priceEur: 150,
      commissionEur: 30,
      netEur: 120,
    });
  });

  it("a soma das linhas coincide com os totais", () => {
    const rows = CHROME_DELETE_ITEMS.map((item) => chromeDeletePriceTableRow(item));
    const sumPrice = rows.reduce((acc, row) => acc + row.priceEur, 0);
    const sumCommission = rows.reduce((acc, row) => acc + row.commissionEur, 0);
    const sumNet = rows.reduce((acc, row) => acc + row.netEur, 0);
    expect(sumPrice).toBe(410);
    expect(sumCommission).toBe(82);
    expect(sumNet).toBe(328);
  });
});

describe("Chrome Delete na Calculadora Rápida", () => {
  it("cria um preset fixo por item da tabela", () => {
    expect(CHROME_DELETE_SERVICE_PRESETS).toHaveLength(CHROME_DELETE_ITEMS.length);
    for (const preset of CHROME_DELETE_SERVICE_PRESETS) {
      expect(preset.marginUnit).toBe("flat");
      expect(preset.defaultHours).toBe(0);
      expect(preset.suggestedMaterialId).toBe("none");
    }
    expect(ALL_SERVICE_PRESETS.length).toBeGreaterThan(CHROME_DELETE_SERVICE_PRESETS.length);
  });

  it("gera uma linha de preço fixo que totaliza o preço do item", () => {
    const preset = CHROME_DELETE_SERVICE_PRESETS[0];
    const line = createQuickLineFromPreset(preset.id, "line-x");
    expect(line.hours).toBe(0);
    expect(line.marginUnit).toBe("flat");
    expect(line.materialQuantity).toBe(0);

    const breakdown = calculateQuickLine(line, 34.44);
    expect(breakdown.laborCost).toBe(0);
    expect(breakdown.materialCost).toBe(0);
    expect(breakdown.profitMargin).toBe(preset.defaultMargin);
    expect(breakdown.lineTotalBeforeVat).toBe(preset.defaultMargin);
  });
});
