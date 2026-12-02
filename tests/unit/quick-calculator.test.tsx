import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  buildPackageLines,
  buildQuickCalculatorPrefill,
  calculatePackageTrackComparison,
  calculateQuickQuote,
  createQuickLineFromPreset,
  decodeQuickCalculatorPrefill,
  encodeQuickCalculatorPrefill,
  EXCEL_DEFAULT_FIXED_HOURLY_COST,
  formatGoodBetterBestWhatsAppText,
  formatQuickQuoteSummaryText,
  XMOTION_PACKAGE_TEMPLATES,
} from "@/domains/pricing/quick-calculator";
import { navSectionsForRole } from "@/components/xflow/Sidebar";
import { QuickCalculatorView } from "@/app/quotes/calculator/QuickCalculatorView";
import { AppShell } from "@/components/xflow/AppShell";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => "/",
}));

describe("Quick Calculator domain engine", () => {
  it("reproduces the exact X-Motion spreadsheet math (hours, material, hourly margin, 23% VAT)", () => {
    const result = calculateQuickQuote({
      fixedHourlyCost: EXCEL_DEFAULT_FIXED_HOURLY_COST,
      vatRate: 23,
      discountRate: 0,
      lines: [
        {
          id: "l1",
          serviceId: "car_wrapping",
          serviceName: "Car Wrapping",
          hours: 22,
          materialId: "custom",
          materialName: "Material",
          materialUnit: "linear_meter",
          materialUnitPrice: 27.72,
          materialQuantity: 17,
          wasteRatePercent: 0,
          marginValue: 24.18,
          marginUnit: "per_hour",
        },
      ],
    });

    expect(result.totalLaborCost).toBe(757.68);
    expect(result.totalMaterialCost).toBe(471.24);
    expect(result.totalProfitMargin).toBe(531.96);
    expect(result.finalPriceBeforeVat).toBe(1760.88);
    expect(result.vatAmount).toBe(405);
    expect(result.finalPriceWithVat).toBe(2165.88);
  });

  it("supports multiple services with distinct margin units (per_hour, flat, per_unit), waste and discount", () => {
    const result = calculateQuickQuote({
      fixedHourlyCost: 34.44,
      vatRate: 23,
      discountRate: 10,
      lines: [
        {
          id: "l1",
          serviceId: "chrome_delete",
          serviceName: "Chrome Delete",
          hours: 3,
          materialId: "chrome_delete",
          materialName: "Chrome Delete",
          materialUnit: "linear_meter",
          materialUnitPrice: 1,
          materialQuantity: 10,
          wasteRatePercent: 10, // 10 * 1 * 1.1 = 11.00
          marginValue: 93.78,
          marginUnit: "flat",
        },
        {
          id: "l2",
          serviceId: "pintura_pincas",
          serviceName: "Pintura de Pinças",
          hours: 4,
          materialId: "spray_pinca",
          materialName: "Spray (por pinça)",
          materialUnit: "unit",
          materialUnitPrice: 10,
          materialQuantity: 4,
          wasteRatePercent: 0, // 4 * 10 = 40.00
          marginValue: 36.52,
          marginUnit: "per_unit", // 4 * 36.52 = 146.08
        },
      ],
    });

    expect(result.totalHours).toBe(7);
    expect(result.totalLaborCost).toBe(241.08);
    expect(result.totalMaterialCost).toBe(51);
    expect(result.totalProfitMargin).toBe(239.86);
    expect(result.subtotalBeforeVat).toBe(531.94);
    expect(result.discountAmount).toBe(53.19);
    expect(result.finalPriceBeforeVat).toBe(478.75);
    expect(result.vatAmount).toBe(110.11);
    expect(result.finalPriceWithVat).toBe(588.86);
  });

  it("round-trips prefill payload safely and rejects malformed payloads", () => {
    const line = createQuickLineFromPreset("full_ppf", "l1");
    line.hours = 10;
    line.materialQuantity = 12;
    const input = {
      fixedHourlyCost: 34.44,
      vatRate: 23,
      discountRate: 0,
      lines: [line],
    };
    const result = calculateQuickQuote(input);
    const prefill = buildQuickCalculatorPrefill(input, result);
    const encoded = encodeQuickCalculatorPrefill(prefill);
    const decoded = decodeQuickCalculatorPrefill(encoded);

    expect(decoded).not.toBeNull();
    expect(decoded?.serviceLines[0].name).toBe("Full PPF");
    expect(decoded?.costLines[0].name).toBe("Full PPF");
    expect(decoded?.finalPriceBeforeVat).toBe(result.finalPriceBeforeVat);
    expect(decodeQuickCalculatorPrefill("invalid%%%")).toBeNull();

    const text = formatQuickQuoteSummaryText(input, result);
    expect(text).toContain("Estimativa X-Motion");
    expect(text).toContain("Full PPF");
  });

  it("calculates Good/Better/Best package tiers deterministically for PPF and Wrap tracks", () => {
    expect(XMOTION_PACKAGE_TEMPLATES).toHaveLength(6);

    const ppfComparison = calculatePackageTrackComparison("ppf", {
      fixedHourlyCost: 34.44,
      vatRate: 23,
      discountRate: 0,
      defaultWasteRate: 0,
    });

    expect(ppfComparison.map((item) => item.template.tier)).toEqual(["best", "better", "good"]);
    expect(ppfComparison[0].result.finalPriceBeforeVat).toBe(2046.82);
    expect(ppfComparison[0].result.finalPriceWithVat).toBe(2517.59);
    expect(ppfComparison[1].result.finalPriceBeforeVat).toBe(925.47);
    expect(ppfComparison[1].result.finalPriceWithVat).toBe(1138.33);
    expect(ppfComparison[2].result.finalPriceBeforeVat).toBe(320.69);
    expect(ppfComparison[2].result.finalPriceWithVat).toBe(394.45);

    const wrapComparison = calculatePackageTrackComparison("wrap", {
      fixedHourlyCost: 34.44,
      vatRate: 23,
      discountRate: 0,
      defaultWasteRate: 0,
    });

    expect(wrapComparison.map((item) => item.template.tier)).toEqual(["best", "better", "good"]);
    expect(wrapComparison[0].result.finalPriceBeforeVat).toBe(2429.96);
    expect(wrapComparison[1].result.finalPriceBeforeVat).toBe(2009.64);
    expect(wrapComparison[2].result.finalPriceBeforeVat).toBe(410);
    expect(wrapComparison[2].result.finalPriceWithVat).toBe(504.3);

    const whatsappText = formatGoodBetterBestWhatsAppText({
      track: "ppf",
      tiers: ppfComparison,
      clientName: "Diogo",
      vehicleLabel: "BMW M3",
    });

    expect(whatsappText).toContain("Diogo");
    expect(whatsappText).toContain("BMW M3");
    expect(whatsappText).toContain("1. PPF Integral X-Motion");
    expect(whatsappText).toContain("2. PPF Pack Frontal Completo");
    expect(whatsappText).toContain("3. PPF Zonas de Desgaste");
    expect(whatsappText).toContain("Passaporte Digital");
    expect(whatsappText).not.toMatch(/atelier/i);
  });

  it("builds editable calculator lines for the Good Wrap/Details package using Chrome Delete items", () => {
    const goodWrap = XMOTION_PACKAGE_TEMPLATES.find(
      (item) => item.track === "wrap" && item.tier === "good"
    );
    expect(goodWrap).toBeDefined();
    const lines = buildPackageLines(goodWrap!, { defaultWasteRate: 5 });
    expect(lines).toHaveLength(6);
    expect(lines.every((line) => line.hours === 0)).toBe(true);
  });
});

describe("Quick Calculator RBAC & Mobile Navigation", () => {
  it("exposes Calculadora in Sidebar only to admin and workshop_manager", () => {
    const adminHrefs = navSectionsForRole("admin").flatMap((s) =>
      s.items.map((i) => i.href)
    );
    const managerHrefs = navSectionsForRole("workshop_manager").flatMap((s) =>
      s.items.map((i) => i.href)
    );
    const techHrefs = navSectionsForRole("technician").flatMap((s) =>
      s.items.map((i) => i.href)
    );

    expect(adminHrefs).toContain("/quotes/calculator");
    expect(managerHrefs).toContain("/quotes/calculator");
    expect(techHrefs).not.toContain("/quotes/calculator");
  });

  it("renders mobile header 1-tap shortcut for management roles and hides it for technicians", () => {
    const { rerender } = render(
      <AppShell
        user={{ name: "Admin", email: "admin@xmotion.pt", role: "admin" }}
      >
        <div>Conteúdo</div>
      </AppShell>
    );

    expect(screen.getByLabelText("Calculadora Rápida")).toBeInTheDocument();

    rerender(
      <AppShell
        user={{ name: "Técnico", email: "tech@xmotion.pt", role: "technician" }}
      >
        <div>Conteúdo</div>
      </AppShell>
    );

    expect(screen.queryByLabelText("Calculadora Rápida")).not.toBeInTheDocument();
  });

  it("allows adding services and updating totals interactively in QuickCalculatorView", () => {
    render(
      <QuickCalculatorView
        initialFixedHourlyCost={34.44}
        policyHourlyCost={null}
        initialVatRate={23}
        defaultWasteRate={0}
        stockMaterials={[]}
      />
    );

    expect(screen.getByText("Calculadora Rápida")).toBeInTheDocument();
    const addChromeDelete = screen.getByRole("button", { name: "Chrome Delete" });
    fireEvent.click(addChromeDelete);

    expect(screen.getByText(/2 serviços/)).toBeInTheDocument();
    expect(screen.getByLabelText("Remover serviço 2")).toBeInTheDocument();
  });

  it("switches Good/Better/Best package tracks, loads a package in 1 click, and copies 3-tier WhatsApp proposal", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <QuickCalculatorView
        initialFixedHourlyCost={34.44}
        policyHourlyCost={null}
        initialVatRate={23}
        defaultWasteRate={0}
        stockMaterials={[]}
      />
    );

    expect(screen.getByText("PPF Integral X-Motion")).toBeInTheDocument();
    expect(screen.getByText("PPF Pack Frontal Completo")).toBeInTheDocument();
    expect(screen.getByText("PPF Zonas de Desgaste")).toBeInTheDocument();

    const betterBtn = screen.getByRole("button", { name: /PPF Pack Frontal Completo/i });
    fireEvent.click(betterBtn);
    expect(betterBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("Mão de obra (horas)")).toHaveValue("12");

    fireEvent.change(screen.getByLabelText("Cliente (WhatsApp)"), {
      target: { value: "André" },
    });
    fireEvent.change(screen.getByLabelText("Viatura / Modelo (WhatsApp)"), {
      target: { value: "Tesla Model 3" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Copiar WhatsApp \(3 Pacotes\)/i }));
    await waitFor(() => {
      expect(screen.getByText("Proposta 3 Pacotes copiada")).toBeInTheDocument();
    });
    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedText = writeText.mock.calls[0][0] as string;
    expect(copiedText).toContain("André");
    expect(copiedText).toContain("Tesla Model 3");
    expect(copiedText).toContain("1. PPF Integral X-Motion");
    expect(copiedText).toContain("2. PPF Pack Frontal Completo");
    expect(copiedText).toContain("3. PPF Zonas de Desgaste");

    fireEvent.click(screen.getByRole("button", { name: /Linha B · Cor & Presença/i }));
    expect(screen.getByText("Color PPF Integral")).toBeInTheDocument();
    expect(screen.getByText("Car Wrap Integral")).toBeInTheDocument();
    expect(screen.getByText("Pack Presença & Detalhes")).toBeInTheDocument();
  });
});
