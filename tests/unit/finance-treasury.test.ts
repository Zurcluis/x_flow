import { describe, expect, it } from "vitest";
import {
  buildCashPosition,
  buildInvoiceReceivables,
  buildTransactionsCsv,
  canEditMovementMetadata,
  includedVatFromGross,
  inferServiceCategoryFromTitle,
  isInvoiceOpenOverdue,
  monthlyAmountFor,
  movementReverseState,
  remainingFixedCostsThisMonth,
} from "@/domains/finance/presentation";

describe("Finance presentation helpers", () => {
  it("calculates included VAT from gross amount deterministically", () => {
    expect(includedVatFromGross(123, 23)).toBe(23);
    expect(includedVatFromGross(106, 6)).toBe(6);
    expect(includedVatFromGross(113, 13)).toBe(13);
    expect(includedVatFromGross(100, 0)).toBe(0);
    expect(includedVatFromGross(0, 23)).toBe(0);
    expect(includedVatFromGross(-50, 23)).toBe(0);
  });

  it("normalizes recurring amounts to monthly equivalents", () => {
    expect(monthlyAmountFor(600, "monthly")).toBe(600);
    expect(monthlyAmountFor(300, "quarterly")).toBe(100);
    expect(monthlyAmountFor(1200, "yearly")).toBe(100);
  });

  it("builds UTF-8 BOM CSV with semicolon separator and Portuguese decimal comma", () => {
    const csv = buildTransactionsCsv([
      {
        occurredAt: "2026-12-01T12:00:00Z",
        type: "expense",
        description: 'Combustível "Frota"',
        categoryName: "Combustível e deslocações",
        bankAccountName: "Millennium BCP",
        paymentMethod: "bank_transfer",
        reference: "FT 2026/10",
        amount: 123,
        vatAmount: 23,
        sourceType: "manual",
      },
      {
        occurredAt: "2026-12-01T12:00:00Z",
        type: "transfer",
        description: "Reforço caixa",
        bankAccountName: "Millennium BCP",
        transferToAccountName: "Caixa",
        paymentMethod: "bank_transfer",
        amount: 200,
        vatAmount: 0,
        sourceType: "manual",
      },
    ]);

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"Saída";"Combustível ""Frota"""');
    expect(csv).toContain("123,00;23,00");
    expect(csv).toContain('"Transferência";"Reforço caixa";"";"";"";"";"";"Millennium BCP";"Caixa"');
  });

  it("infers service category from calendar job titles", () => {
    expect(inferServiceCategoryFromTitle("Full PPF")).toBe("PPF");
    expect(inferServiceCategoryFromTitle("Wrap Parcial / Chrome Delete")).toBe("Chrome Delete");
    expect(inferServiceCategoryFromTitle("Car Wrap (Mudança de Cor)")).toBe("Car Wrap");
    expect(inferServiceCategoryFromTitle("Detailing & Polimento")).toBe("Detailing & Polimento");
    expect(inferServiceCategoryFromTitle("Proteção Cerâmica")).toBe("Proteção Cerâmica");
    expect(inferServiceCategoryFromTitle("Película Solar / Vidros")).toBe("Película Solar / Vidros");
  });
});

describe("Movement reverse state", () => {
  it("marks a plain movement as reversible", () => {
    expect(movementReverseState({})).toBe("reversible");
  });

  it("marks a reversed movement as reversed", () => {
    expect(movementReverseState({ isReversed: true })).toBe("reversed");
  });

  it("marks a reversal entry as reversal", () => {
    expect(movementReverseState({ reversalOfId: "x" })).toBe("reversal");
  });

  it("prefers reversal over reversed when both are set", () => {
    expect(movementReverseState({ reversalOfId: "x", isReversed: true })).toBe("reversal");
  });
});

describe("Movement metadata editability", () => {
  it("allows editing a plain manual movement", () => {
    expect(canEditMovementMetadata({ sourceType: "manual" })).toBe(true);
  });

  it("blocks editing for non-manual sources", () => {
    expect(canEditMovementMetadata({ sourceType: "invoice_payment" })).toBe(false);
  });

  it("blocks editing a reversed movement", () => {
    expect(canEditMovementMetadata({ sourceType: "manual", isReversed: true })).toBe(false);
  });

  it("blocks editing a reversal entry", () => {
    expect(canEditMovementMetadata({ sourceType: "manual", reversalOfId: "x" })).toBe(false);
  });
});

describe("Finance receivables & cash position", () => {
  const today = "2026-10-18";

  it("splits open invoices into pendingToCome and overdue without overlap", () => {
    const result = buildInvoiceReceivables(
      [
        { paymentStatus: "paid", dueAt: "2026-10-01", totalAmount: 100 },
        { paymentStatus: "pending", dueAt: "2026-11-01", totalAmount: 200 },
        { paymentStatus: "pending", dueAt: "2026-10-10", totalAmount: 50 },
        { paymentStatus: "overdue", dueAt: "2026-11-01", totalAmount: 30 },
        { paymentStatus: "cancelled", dueAt: "2026-10-10", totalAmount: 999 },
      ],
      today
    );

    expect(result.pendingToCome).toEqual({ total: 200, count: 1 });
    expect(result.overdue).toEqual({ total: 80, count: 2 });
    expect(result.receivable).toEqual({ total: 280, count: 3 });
  });

  it("does not count a past-due invoice in pendingToCome", () => {
    const result = buildInvoiceReceivables(
      [{ paymentStatus: "pending", dueAt: "2026-10-10", totalAmount: 50 }],
      today
    );

    expect(result.pendingToCome).toEqual({ total: 0, count: 0 });
    expect(result.overdue).toEqual({ total: 50, count: 1 });
    expect(result.receivable).toEqual({ total: 50, count: 1 });
  });

  it("returns zeros for an empty invoice list", () => {
    const result = buildInvoiceReceivables([], today);

    expect(result.pendingToCome).toEqual({ total: 0, count: 0 });
    expect(result.overdue).toEqual({ total: 0, count: 0 });
    expect(result.receivable).toEqual({ total: 0, count: 0 });
  });

  it("treats an empty dueAt as pending or overdue based on status", () => {
    expect(
      isInvoiceOpenOverdue({ paymentStatus: "pending", dueAt: "" }, today)
    ).toBe(false);
    expect(
      isInvoiceOpenOverdue({ paymentStatus: "overdue", dueAt: "" }, today)
    ).toBe(true);

    const result = buildInvoiceReceivables(
      [
        { paymentStatus: "pending", dueAt: "", totalAmount: 40 },
        { paymentStatus: "overdue", dueAt: "", totalAmount: 60 },
      ],
      today
    );

    expect(result.pendingToCome).toEqual({ total: 40, count: 1 });
    expect(result.overdue).toEqual({ total: 60, count: 1 });
  });

  it("never marks paid or cancelled invoices as open overdue", () => {
    expect(
      isInvoiceOpenOverdue({ paymentStatus: "paid", dueAt: "2026-10-01" }, today)
    ).toBe(false);
    expect(
      isInvoiceOpenOverdue({ paymentStatus: "cancelled", dueAt: "2026-10-01" }, today)
    ).toBe(false);
  });

  it("builds a positive cash position", () => {
    expect(
      buildCashPosition({
        cashNow: 1000,
        receivableTotal: 500,
        remainingFixedCosts: 300,
      })
    ).toEqual({
      cashNow: 1000,
      withReceivables: 1500,
      afterFixedCosts: 1200,
    });
  });

  it("allows a negative after-fixed-costs position without clamping", () => {
    expect(
      buildCashPosition({
        cashNow: 100,
        receivableTotal: 50,
        remainingFixedCosts: 400,
      })
    ).toEqual({
      cashNow: 100,
      withReceivables: 150,
      afterFixedCosts: -250,
    });
  });

  it("rounds cash position to two decimals", () => {
    const result = buildCashPosition({
      cashNow: 0.1,
      receivableTotal: 0.2,
      remainingFixedCosts: 0.05,
    });

    expect(result.withReceivables).toBe(0.3);
    expect(result.afterFixedCosts).toBe(0.25);
  });
});

describe("Finance remaining fixed costs this month", () => {
  const today = "2026-10-18";

  it("counts an unposted monthly rule", () => {
    expect(
      remainingFixedCostsThisMonth(
        [{ id: "r1", amount: 630.74, frequency: "monthly", startsAt: "2026-01-01" }],
        [],
        today
      )
    ).toBe(630.74);
  });

  it("ignores rules already posted this month", () => {
    expect(
      remainingFixedCostsThisMonth(
        [{ id: "r1", amount: 630.74, frequency: "monthly", startsAt: "2026-01-01" }],
        ["r1:2026-10"],
        today
      )
    ).toBe(0);
  });

  it("aligns quarterly and yearly occurrences to the start month", () => {
    const rules = [
      { id: "q-align", amount: 300, frequency: "quarterly" as const, startsAt: "2026-01-01" },
      { id: "q-off", amount: 300, frequency: "quarterly" as const, startsAt: "2026-02-01" },
      { id: "y-align", amount: 1200, frequency: "yearly" as const, startsAt: "2025-10-01" },
      { id: "y-off", amount: 1200, frequency: "yearly" as const, startsAt: "2025-05-01" },
    ];
    expect(remainingFixedCostsThisMonth(rules, [], today)).toBe(1500);
  });

  it("excludes rules not yet started or already ended", () => {
    const rules = [
      { id: "future", amount: 100, frequency: "monthly" as const, startsAt: "2026-12-01" },
      {
        id: "ended",
        amount: 200,
        frequency: "monthly" as const,
        startsAt: "2026-01-01",
        endsAt: "2026-08-31",
      },
      {
        id: "active",
        amount: 50,
        frequency: "monthly" as const,
        startsAt: "2026-01-01",
        endsAt: "2026-10-31",
      },
    ];
    expect(remainingFixedCostsThisMonth(rules, [], today)).toBe(50);
  });

  it("returns zero for an invalid today key", () => {
    expect(
      remainingFixedCostsThisMonth(
        [{ id: "r1", amount: 100, frequency: "monthly", startsAt: "2026-01-01" }],
        [],
        "invalid"
      )
    ).toBe(0);
  });
});
