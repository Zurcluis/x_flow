import { describe, expect, it } from "vitest";
import {
  buildOfficialQuoteBaseName,
  buildOfficialQuoteHtml,
  buildOriginalColorCareNote,
  formatQuotePricePt,
  inferQuickQuoteServiceKey,
  QUICK_QUOTE_SERVICE_PRESETS,
  requiresExtraDisassemblyForOriginalColor,
} from "./official-pdf-template";

describe("official-pdf-template", () => {
  it("formats Portuguese currency cleanly", () => {
    expect(formatQuotePricePt("2000")).toBe("2.000,00 €");
    expect(formatQuotePricePt("2.200,50")).toBe("2.200,50 €");
    expect(formatQuotePricePt("295")).toBe("295,00 €");
  });

  it("never includes price in quote filenames", () => {
    const base = buildOfficialQuoteBaseName("Álvaro Silva", "Mercedes-Benz A45 AMG", "premium");
    expect(base).toBe("orcamento_alvaro_silva_mercedes_benz_a45_amg_premium");
    expect(base).not.toMatch(/2000|2200/);
  });

  it("enables 20% deposit only for large jobs by default", () => {
    expect(QUICK_QUOTE_SERVICE_PRESETS.car_wrap.isLargeJob).toBe(true);
    expect(QUICK_QUOTE_SERVICE_PRESETS.ppf_integral.isLargeJob).toBe(true);
    expect(QUICK_QUOTE_SERVICE_PRESETS.color_ppf.isLargeJob).toBe(true);
    expect(QUICK_QUOTE_SERVICE_PRESETS.chrome_delete.isLargeJob).toBe(false);
    expect(QUICK_QUOTE_SERVICE_PRESETS.moto_parcial.isLargeJob).toBe(false);
    expect(QUICK_QUOTE_SERVICE_PRESETS.ppf_frontal.isLargeJob).toBe(false);
    expect(QUICK_QUOTE_SERVICE_PRESETS.peliculas_solares.isLargeJob).toBe(false);
    expect(QUICK_QUOTE_SERVICE_PRESETS.vinil_interiores.isLargeJob).toBe(false);
    expect(QUICK_QUOTE_SERVICE_PRESETS.publicidade_viatura.isLargeJob).toBe(false);
    expect(QUICK_QUOTE_SERVICE_PRESETS.publicidade_montra.isLargeJob).toBe(false);
  });

  it("infers service key from lead serviceRequested", () => {
    expect(inferQuickQuoteServiceKey("Car Wrap")).toBe("car_wrap");
    expect(inferQuickQuoteServiceKey("Color PPF")).toBe("color_ppf");
    expect(inferQuickQuoteServiceKey("Mota")).toBe("moto_parcial");
    expect(inferQuickQuoteServiceKey("Chrome Delete")).toBe("chrome_delete");
    expect(inferQuickQuoteServiceKey("Películas Solares")).toBe("peliculas_solares");
    expect(inferQuickQuoteServiceKey("Vinil de Interiores")).toBe("vinil_interiores");
    expect(inferQuickQuoteServiceKey("Publicidade em Viaturas")).toBe("publicidade_viatura");
    expect(inferQuickQuoteServiceKey("Publicidade em Montras")).toBe("publicidade_montra");
  });

  it("renders official HTML with 20% reason when enabled and omits date", () => {
    const html = buildOfficialQuoteHtml({
      logoUrl: "/logo/logo-xmotion-completo.png",
      clientName: "Álvaro Silva",
      vehicleLabel: "Mercedes A45 AMG (2015)",
      originalColor: "Branca",
      targetColor: "Satin Burnt Copper",
      contactPhone: "+351 935 202 693",
      tierKind: "premium",
      tierEyebrowLabel: "Orçamento Prestação de Serviços · Opção Premium",
      serviceHeading: "Car Wrap Integral",
      serviceRefSubtitle: "Película de Gama Premium",
      bullets: ["Preparação e aplicação integral."],
      filmSpecLabel: "Gama Premium",
      qualitySpecLabel: "Elevada conformabilidade",
      priceInput: "2200",
      notes: ["Confirmar amostra física em Barcelos."],
      includeDepositClause: true,
    });

    expect(html).toContain("2.200,00 €");
    expect(html).toContain("para reserva de material e agendamento");
    expect(html).toContain("Satin Burnt Copper");
    expect(html).not.toContain("DATA");
  });

  it("detects light, red and yellow original colors for extra disassembly note", () => {
    expect(requiresExtraDisassemblyForOriginalColor("Branca")).toBe(true);
    expect(requiresExtraDisassemblyForOriginalColor("Vermelho")).toBe(true);
    expect(requiresExtraDisassemblyForOriginalColor("Amarelo")).toBe(true);
    expect(requiresExtraDisassemblyForOriginalColor("Cinza Prata")).toBe(true);
    expect(requiresExtraDisassemblyForOriginalColor("Preta")).toBe(false);

    const note = buildOriginalColorCareNote("Branca");
    expect(note).toContain("branca");
    expect(note).toContain("maior desmontagem de componentes");
  });
});
