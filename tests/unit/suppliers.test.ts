import { describe, expect, it } from "vitest";
import {
  buildMultiItemSupplierMessage,
  CORE_SUPPLIERS,
  resolveSupplierDirectory,
  resolveSupplierForMaterial,
} from "@/domains/materials/suppliers";
import type { Material, PurchaseOrder } from "@/domains/materials/types";

function makeMaterial(overrides: Partial<Material>): Material {
  return {
    id: "mat-1",
    organizationId: "org-1",
    brand: "Carlike",
    name: "Nardo Grey",
    type: "cast_vinyl",
    finish: "Gloss",
    rollWidthMeters: 1.52,
    costPerMeter: 18,
    pricePerMeter: 45,
    currentStockMeters: 10,
    minimumStockAlertMeters: 5,
    unit: "meter",
    status: "available",
    ...overrides,
  };
}

describe("suppliers domain", () => {
  it("includes the 4 core X-Motion suppliers", () => {
    const names = CORE_SUPPLIERS.map((s) => s.name);
    expect(names).toEqual(["Carlike", "Tech PPF", "Spandex", "Sign Film"]);
  });

  it("maps materials to the right core supplier by brand or supplierName", () => {
    expect(resolveSupplierForMaterial(makeMaterial({ brand: "Carlike" }))).toBe("Carlike");
    expect(
      resolveSupplierForMaterial(
        makeMaterial({ brand: "XPEL", type: "ppf_gloss", supplierName: "Tech PPF" })
      )
    ).toBe("Tech PPF");
    expect(
      resolveSupplierForMaterial(
        makeMaterial({ brand: "Oracal", name: "970RA Preto Brilhante" })
      )
    ).toBe("Spandex");
    expect(
      resolveSupplierForMaterial(makeMaterial({ brand: "3M", name: "2080 Gloss Black" }))
    ).toBe("Sign Film");
  });

  it("aggregates catalog materials, critical stock, and open orders per supplier", () => {
    const materials: Material[] = [
      makeMaterial({ id: "m1", brand: "Oracal", name: "Preto Brilhante", status: "low_stock" }),
      makeMaterial({ id: "m2", brand: "3M", name: "2080 Satin", status: "available" }),
      makeMaterial({
        id: "m3",
        brand: "Avery",
        name: "Supreme",
        supplierName: "Fornecedor Extra",
        status: "out_of_stock",
      }),
    ];
    const orders: PurchaseOrder[] = [
      {
        id: "po-1",
        orderNumber: "PO-2026-0001-111",
        supplierName: "Spandex",
        supplierPhone: "351910000001",
        materialName: "Oracal 970RA Preto Brilhante",
        quantityRolls: 2,
        metersPerRoll: 25,
        totalMeters: 50,
        status: "sent",
        createdAt: "2026-12-16T08:00:00Z",
      },
    ];

    const directory = resolveSupplierDirectory(materials, orders);
    const spandex = directory.find((d) => d.name === "Spandex");
    const signFilm = directory.find((d) => d.name === "Sign Film");
    const extra = directory.find((d) => d.name === "Fornecedor Extra");

    expect(spandex?.materials).toHaveLength(1);
    expect(spandex?.criticalCount).toBe(1);
    expect(spandex?.openOrdersCount).toBe(1);
    expect(spandex?.lastPhone).toBe("351910000001");

    expect(signFilm?.materials).toHaveLength(1);
    expect(signFilm?.criticalCount).toBe(0);

    expect(extra?.isCore).toBe(false);
    expect(extra?.criticalCount).toBe(1);
  });

  it("builds a consolidated WhatsApp and Email message for multi-item orders", () => {
    const msg = buildMultiItemSupplierMessage(
      "Spandex",
      [
        {
          orderNumber: "PO-2026-0001",
          materialName: "Oracal 970RA Preto Brilhante",
          quantityRolls: 2,
          metersPerRoll: 25,
        },
        {
          orderNumber: "PO-2026-0002",
          materialName: "Oracal 651 Preto Brilhante",
          quantityRolls: 1,
          metersPerRoll: 50,
        },
      ],
      "Urgente para sexta-feira"
    );

    expect(msg.emailSubject).toContain("2 referências · 3 rolo(s)");
    expect(msg.whatsappText).toContain("Oracal 970RA Preto Brilhante: 2 rolo(s) × 25 m (50 m)");
    expect(msg.whatsappText).toContain("Oracal 651 Preto Brilhante: 1 rolo(s) × 50 m (50 m)");
    expect(msg.whatsappText).toContain("Urgente para sexta-feira");
    expect(msg.emailBody).toContain("Bom dia Spandex");
  });
});
