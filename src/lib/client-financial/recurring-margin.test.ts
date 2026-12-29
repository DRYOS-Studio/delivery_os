import { describe, expect, it } from "vitest";
import type { OperationCostBreakdown } from "@/lib/db/queries/operation-costs";
import {
  computeClientRecurringMargin,
  formatRecurringMarginPct,
  RECURRING_MARGIN_ALERT_THRESHOLD_PCT,
  recurringMarginBelowAlert,
} from "@/lib/client-financial/recurring-margin";
import {
  pickClientChargeHighlight,
  remapClientChargesAsOf,
} from "@/lib/client-financial/charge-highlight";
import { isDryosInternalFinancialClient } from "@/lib/client-financial/dryos-internal-client";
import type { ClientChargeRow } from "@/lib/db/queries/client-charges";

function emptyBreakdown(
  partial: Partial<OperationCostBreakdown> = {},
): OperationCostBreakdown {
  return {
    fixedCost: 0,
    categorySubtotals: {},
    adHocMonthly: 0,
    adHocOnceTotal: 0,
    adHocItems: [],
    allocations: [],
    allocationsTotal: 0,
    taxRatePct: null,
    taxMonthlyAmount: 0,
    totalMonthly: 0,
    chargedRevenue: null,
    ...partial,
  };
}

describe("computeClientRecurringMargin", () => {
  it("MRR 397, imposto 6%, sem cobrança no mês → 373,18 e 94,0%", () => {
    const r = computeClientRecurringMargin({
      isInternalClient: false,
      ops: [
        {
          mrr: 397,
          taxRatePct: 6,
          breakdown: emptyBreakdown(),
        },
      ],
    });
    expect(r.kind).toBe("ok");
    if (r.kind !== "ok") return;
    expect(r.value).toBeCloseTo(373.18, 2);
    expect(r.pct).toBeCloseTo(94, 1);
    expect(r.belowAlert).toBe(false);
    expect(r.hasDirectCost).toBe(false);
  });

  it("MRR 5.000, imposto 6%, sem custo → margem 4.700", () => {
    const r = computeClientRecurringMargin({
      isInternalClient: false,
      ops: [{ mrr: 5000, taxRatePct: 6, breakdown: emptyBreakdown() }],
    });
    expect(r.kind).toBe("ok");
    if (r.kind !== "ok") return;
    expect(r.value).toBeCloseTo(4700, 2);
  });

  it("54,96% alerta; 55% sem alerta (comparação sem arredondar)", () => {
    const mrr = 1000;
    const tax = 0;
    const costFor5496 = mrr - tax - mrr * 0.5496;
    const rLow = computeClientRecurringMargin({
      isInternalClient: false,
      ops: [
        {
          mrr,
          taxRatePct: 0,
          breakdown: emptyBreakdown({
            adHocMonthly: costFor5496,
            categorySubtotals: { a_classificar: costFor5496 },
          }),
        },
      ],
    });
    expect(rLow.kind).toBe("ok");
    if (rLow.kind !== "ok") return;
    expect(rLow.pct).toBeCloseTo(54.96, 2);
    expect(recurringMarginBelowAlert(rLow.pct!)).toBe(true);
    expect(rLow.belowAlert).toBe(true);

    const costFor55 = mrr - tax - mrr * 0.55;
    const rOk = computeClientRecurringMargin({
      isInternalClient: false,
      ops: [
        {
          mrr,
          taxRatePct: 0,
          breakdown: emptyBreakdown({
            adHocMonthly: costFor55,
            categorySubtotals: { a_classificar: costFor55 },
          }),
        },
      ],
    });
    expect(rOk.kind).toBe("ok");
    if (rOk.kind !== "ok") return;
    expect(rOk.pct).toBeCloseTo(55, 4);
    expect(recurringMarginBelowAlert(rOk.pct!)).toBe(false);
    expect(rOk.belowAlert).toBe(false);
  });

  it("custo futuro projetado abaixo de 55%", () => {
    const current = computeClientRecurringMargin({
      isInternalClient: false,
      ops: [
        {
          mrr: 1000,
          taxRatePct: 0,
          breakdown: emptyBreakdown({ adHocMonthly: 400 }),
        },
      ],
    });
    expect(current.kind).toBe("ok");
    if (current.kind !== "ok") return;
    expect(current.belowAlert).toBe(false);

    const projected = computeClientRecurringMargin({
      isInternalClient: false,
      ops: [
        {
          mrr: 1000,
          taxRatePct: 0,
          breakdown: emptyBreakdown({ adHocMonthly: 400 }),
        },
      ],
      projectedOps: [
        {
          mrr: 1000,
          taxRatePct: 0,
          breakdown: emptyBreakdown({ adHocMonthly: 500 }),
        },
      ],
      projectedFromDate: "2026-02-01",
    });
    expect(projected.kind).toBe("ok");
    if (projected.kind !== "ok") return;
    expect(projected.projected?.belowAlert).toBe(true);
    expect(projected.projected?.pct).toBeCloseTo(50, 1);
  });

  it("sem alíquota com MRR → tax_unconfigured", () => {
    const r = computeClientRecurringMargin({
      isInternalClient: false,
      ops: [{ mrr: 100, taxRatePct: null, breakdown: emptyBreakdown() }],
    });
    expect(r.kind).toBe("tax_unconfigured");
  });

  it("MRR zero → no_mrr", () => {
    const r = computeClientRecurringMargin({
      isInternalClient: false,
      ops: [{ mrr: 0, taxRatePct: 6, breakdown: emptyBreakdown() }],
    });
    expect(r.kind).toBe("no_mrr");
  });

  it("cliente interno → internal", () => {
    expect(
      isDryosInternalFinancialClient({
        clientSlug: "dryos",
        activeOperations: [{ isDelivery: true }],
      }),
    ).toBe(true);
    const r = computeClientRecurringMargin({
      isInternalClient: true,
      ops: [{ mrr: 5000, taxRatePct: 6, breakdown: emptyBreakdown() }],
    });
    expect(r.kind).toBe("internal");
  });
});

describe("formatRecurringMarginPct", () => {
  it("uma casa decimal pt-BR", () => {
    expect(formatRecurringMarginPct(94)).toBe("94,0%");
    expect(RECURRING_MARGIN_ALERT_THRESHOLD_PCT).toBe(55);
  });
});

function chargeRow(
  partial: Partial<ClientChargeRow> & Pick<ClientChargeRow, "dueDate" | "status">,
): ClientChargeRow {
  return {
    id: "c1",
    clientId: "cl1",
    clientContractId: null,
    operationId: null,
    chargeType: "mensalidade",
    competence: "2026-01",
    amount: partial.openAmount ?? 100,
    discountKind: "none",
    discountInput: null,
    discountAmount: 0,
    netDue: partial.openAmount ?? 100,
    effectiveStatus: partial.effectiveStatus ?? partial.status,
    openAmount: partial.openAmount ?? 100,
    paidAt: null,
    paidAmount: null,
    paymentMethod: null,
    gatewayFee: null,
    netReceived: null,
    settledAt: null,
    notes: null,
    externalProvider: null,
    externalId: null,
    createdAt: "2026-01-01",
    updatedAt: "2026-01-01",
    ...partial,
  };
}

describe("pickClientChargeHighlight", () => {
  it("prioriza em atraso sobre próxima cobrança", () => {
    const h = pickClientChargeHighlight([
      chargeRow({
        status: "prevista",
        dueDate: "2026-03-01",
        openAmount: 50,
        effectiveStatus: "prevista",
      }),
      chargeRow({
        status: "emitida",
        dueDate: "2025-12-01",
        openAmount: 200,
        effectiveStatus: "atrasada",
      }),
    ]);
    expect(h).toEqual({ kind: "overdue", amount: 200 });
  });

  it("próxima cobrança quando não há atraso", () => {
    const h = pickClientChargeHighlight([
      chargeRow({
        status: "prevista",
        dueDate: "2026-02-15",
        openAmount: 80,
        effectiveStatus: "prevista",
      }),
    ]);
    expect(h).toEqual({ kind: "next", amount: 80, dueDate: "2026-02-15" });
  });

  it("vazio sem cobranças em aberto", () => {
    expect(pickClientChargeHighlight([])).toEqual({ kind: "empty" });
  });
});

describe("remapClientChargesAsOf", () => {
  it("deriva atrasada com data de referência", () => {
    const [row] = remapClientChargesAsOf(
      [
        chargeRow({
          status: "emitida",
          dueDate: "2025-01-10",
          openAmount: 100,
          paidAmount: null,
          effectiveStatus: "emitida",
        }),
      ],
      "2026-01-01",
    );
    expect(row?.effectiveStatus).toBe("atrasada");
  });
});

describe("DRE consumer unchanged", () => {
  it("getOperationsMonthlyCostsBatch ainda é o import da DRE por competência", async () => {
    const mod = await import("@/lib/db/queries/dre-competence-summary");
    expect(mod.loadDreCompetenceSummary).toBeTypeOf("function");
    const costs = await import("@/lib/db/queries/operation-costs");
    expect(costs.getOperationsMonthlyCostsBatch).toBeTypeOf("function");
  });
});