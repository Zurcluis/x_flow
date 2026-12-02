import { describe, expect, it } from "vitest";
import { COMUNICACAO_VISUAL_FILMS } from "@/domains/pricing/comunicacao-visual";
import {
  COMUNICACAO_VISUAL_SERVICE_PRESETS,
  calculateQuickLine,
  createQuickLineFromPreset,
} from "@/domains/pricing/quick-calculator";

describe("Comunicação Visual — vinil impresso", () => {
  it("tem os dois filmes com preço por m² (3551 = 30, 3951 = 45)", () => {
    expect(COMUNICACAO_VISUAL_FILMS).toHaveLength(2);
    const byLabel = new Map(COMUNICACAO_VISUAL_FILMS.map((f) => [f.label, f.pricePerSqm]));
    expect(byLabel.get("Orajet 3551")).toBe(30);
    expect(byLabel.get("Orajet 3951")).toBe(45);
  });

  it("cria presets por m² com margem por unidade e 1 m² por omissão", () => {
    expect(COMUNICACAO_VISUAL_SERVICE_PRESETS).toHaveLength(2);
    for (const preset of COMUNICACAO_VISUAL_SERVICE_PRESETS) {
      expect(preset.marginUnit).toBe("per_unit");
      expect(preset.defaultHours).toBe(0);
      expect(preset.defaultMaterialQuantity).toBe(1);
      expect(preset.defaultMaterialUnit).toBe("m2");
      expect(preset.suggestedMaterialId).toBe("none");
    }
    const prices = COMUNICACAO_VISUAL_SERVICE_PRESETS.map((p) => p.defaultMargin);
    expect(prices).toEqual([30, 45]);
  });

  it("gera uma linha a 30 €/m² (6 m² = 180 €)", () => {
    const preset = COMUNICACAO_VISUAL_SERVICE_PRESETS[0];
    const line = createQuickLineFromPreset(preset.id, "line-3551");
    expect(line.marginUnit).toBe("per_unit");
    expect(line.materialUnit).toBe("m2");
    expect(line.materialQuantity).toBe(1);
    expect(line.hours).toBe(0);

    const breakdown = calculateQuickLine({ ...line, materialQuantity: 6 }, 34.44);
    expect(breakdown.laborCost).toBe(0);
    expect(breakdown.materialCost).toBe(0);
    expect(breakdown.profitMargin).toBe(180);
    expect(breakdown.lineTotalBeforeVat).toBe(180);
  });

  it("gera uma linha a 45 €/m² (4 m² = 180 €)", () => {
    const preset = COMUNICACAO_VISUAL_SERVICE_PRESETS[1];
    const line = createQuickLineFromPreset(preset.id, "line-3951");
    const breakdown = calculateQuickLine({ ...line, materialQuantity: 4 }, 34.44);
    expect(breakdown.profitMargin).toBe(180);
    expect(breakdown.lineTotalBeforeVat).toBe(180);
  });
});
