import { describe, expect, it } from "vitest";
import { computeBreakdown } from "@/lib/db/queries/operation-costs";
import { computeMargin } from "@/lib/utils/margin";
import {
  PARTNER_COMMISSION_CTX_LEGACY,
  PARTNER_COMMISSION_CTX_V2,
} from "@/lib/utils/partner-commission-test-context";

describe("computeBreakdown com imposto", () => {
  it("inclui imposto no total mensal e na margem (3000 × 6% = 180)", () => {
    const breakdown = computeBreakdown(
      "00000000-0000-4000-8000-000000000001",
      [],
      [],
      {
        chargedRevenue: 3000,
        taxRatePct: 6,
        commissionRules: PARTNER_COMMISSION_CTX_LEGACY,
      },
    );
    expect(breakdown.taxMonthlyAmount).toBe(180);
    expect(breakdown.totalMonthly).toBe(180);
    const margin = computeMargin(3000, breakdown.totalMonthly);
    expect(margin.value).toBe(2820);
  });

  it("soma custos mensais vigentes por categoria", () => {
    const opId = "00000000-0000-4000-8000-000000000001";
    const costs = [
      {
        id: "00000000-0000-4000-8000-000000000010",
        operationId: opId,
        label: "Time",
        category: "time" as const,
        amount: 500,
        commissionPercent: null,
        monthlyAmount: 500,
        recurrence: "mensal" as const,
        startedAt: "2026-01-01",
        endedAt: null,
        notes: null,
        referralPartnerId: null,
        referralPartnerName: null,
        createdAt: "",
        updatedAt: "",
      },
      {
        id: "00000000-0000-4000-8000-000000000011",
        operationId: opId,
        label: "Infra",
        category: "infra" as const,
        amount: 300,
        commissionPercent: null,
        monthlyAmount: 300,
        recurrence: "mensal" as const,
        startedAt: "2026-01-01",
        endedAt: null,
        notes: null,
        referralPartnerId: null,
        referralPartnerName: null,
        createdAt: "",
        updatedAt: "",
      },
    ];
    const breakdown = computeBreakdown(opId, costs, [], {
      chargedRevenue: 3000,
      taxRatePct: 6,
      commissionRules: PARTNER_COMMISSION_CTX_V2,
    });
    expect(breakdown.adHocMonthly).toBe(800);
    expect(breakdown.categorySubtotals.time).toBe(500);
    expect(breakdown.categorySubtotals.infra).toBe(300);
    expect(breakdown.taxMonthlyAmount).toBe(180);
    expect(breakdown.totalMonthly).toBe(980);
    const margin = computeMargin(3000, breakdown.totalMonthly);
    expect(margin.value).toBe(2020);
  });

  it("comissão % sobre base com 10% ref (270 + imposto 180)", () => {
    const opId = "00000000-0000-4000-8000-000000000001";
    const costs = [
      {
        id: "00000000-0000-4000-8000-000000000020",
        operationId: opId,
        label: "Parceiro",
        category: "comissoes" as const,
        amount: null,
        commissionPercent: 10,
        monthlyAmount: 270,
        commissionMode: "percent" as const,
        recurrence: "mensal" as const,
        startedAt: "2026-01-01",
        endedAt: null,
        notes: null,
        referralPartnerId: null,
        referralPartnerName: null,
        createdAt: "",
        updatedAt: "",
      },
    ];
    const breakdown = computeBreakdown(opId, costs, [], {
      chargedRevenue: 3000,
      taxRatePct: 6,
      commissionRules: PARTNER_COMMISSION_CTX_V2,
    });
    expect(breakdown.taxMonthlyAmount).toBe(180);
    expect(breakdown.categorySubtotals.comissoes).toBe(270);
    expect(breakdown.adHocMonthly).toBe(270);
    expect(breakdown.totalMonthly).toBe(450);
  });

  it("comissão % com tax_rate 0 na operação ainda usa 10% ref: 270", () => {
    const opId = "00000000-0000-4000-8000-000000000001";
    const costs = [
      {
        id: "00000000-0000-4000-8000-000000000021",
        operationId: opId,
        label: "Parceiro",
        category: "comissoes" as const,
        amount: null,
        commissionPercent: 10,
        monthlyAmount: 270,
        commissionMode: "percent" as const,
        recurrence: "mensal" as const,
        startedAt: "2026-01-01",
        endedAt: null,
        notes: null,
        referralPartnerId: null,
        referralPartnerName: null,
        createdAt: "",
        updatedAt: "",
      },
    ];
    const breakdown = computeBreakdown(opId, costs, [], {
      chargedRevenue: 3000,
      taxRatePct: null,
      commissionRules: PARTNER_COMMISSION_CTX_V2,
    });
    expect(breakdown.taxMonthlyAmount).toBe(0);
    expect(breakdown.categorySubtotals.comissoes).toBe(270);
  });

  it("projeção soma custos vigentes e futuros mensais", () => {
    const opId = "00000000-0000-4000-8000-000000000001";
    const active = {
      id: "00000000-0000-4000-8000-000000000030",
      operationId: opId,
      label: "Vigente",
      category: "time" as const,
      amount: 500,
      commissionPercent: null,
      monthlyAmount: 500,
      recurrence: "mensal" as const,
      startedAt: "2026-01-01",
      endedAt: null,
      notes: null,
      referralPartnerId: null,
      referralPartnerName: null,
      createdAt: "",
      updatedAt: "",
    };
    const upcoming = {
      id: "00000000-0000-4000-8000-000000000031",
      operationId: opId,
      label: "Futuro",
      category: "infra" as const,
      amount: 800,
      commissionPercent: null,
      monthlyAmount: 800,
      recurrence: "mensal" as const,
      startedAt: "2026-11-15",
      endedAt: null,
      notes: null,
      referralPartnerId: null,
      referralPartnerName: null,
      createdAt: "",
      updatedAt: "",
    };
    const current = computeBreakdown(opId, [active], [], {
      chargedRevenue: 3000,
      taxRatePct: 6,
      commissionRules: PARTNER_COMMISSION_CTX_LEGACY,
    });
    const projected = computeBreakdown(opId, [active, upcoming], [], {
      chargedRevenue: 3000,
      taxRatePct: 6,
      commissionRules: PARTNER_COMMISSION_CTX_LEGACY,
    });
    expect(current.adHocMonthly).toBe(500);
    expect(projected.adHocMonthly).toBe(1300);
    expect(projected.totalMonthly).toBeGreaterThan(current.totalMonthly);
  });
});
