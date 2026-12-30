import { describe, expect, it } from "vitest";
import {
  computeCommissionBaseRevenue,
  computeCommissionMonthlyAmount,
  computePartnerCommissionMonthlyAmount,
  resolveOperationCostMonthlyAmount,
} from "@/lib/utils/operation-cost-amount";
import {
  PARTNER_COMMISSION_CTX_LEGACY,
  PARTNER_COMMISSION_CTX_V2,
} from "@/lib/utils/partner-commission-test-context";

describe("operation cost commission", () => {
  it("base líquida: MRR 3000, imposto 6% → 2820", () => {
    expect(computeCommissionBaseRevenue(3000, 6)).toBe(2820);
  });

  it("comissão 10% sobre líquido: (3000 − 180) × 10% = 282", () => {
    expect(computeCommissionMonthlyAmount(3000, 10, 6)).toBe(282);
  });

  it("computeCommissionMonthlyAmount explícito: sem imposto cadastrado base = MRR", () => {
    expect(computeCommissionMonthlyAmount(3000, 10, null)).toBe(300);
    expect(computeCommissionMonthlyAmount(3000, 10, 0)).toBe(300);
  });

  it("parceiro após virada: 10% de referência → 270", () => {
    expect(
      computePartnerCommissionMonthlyAmount(3000, 10, PARTNER_COMMISSION_CTX_V2),
    ).toBe(270);
  });

  it("parceiro antes da virada (default): 6% de referência → 282", () => {
    expect(
      computePartnerCommissionMonthlyAmount(3000, 10, PARTNER_COMMISSION_CTX_LEGACY),
    ).toBe(282);
  });

  it("legado comissão em R$ ignora percent ausente", () => {
    expect(
      resolveOperationCostMonthlyAmount(
        {
          category: "comissoes",
          amount: 150,
          commissionPercent: null,
        },
        { chargedRevenue: 3000, taxRatePct: 6 },
        PARTNER_COMMISSION_CTX_LEGACY,
      ),
    ).toBe(150);
  });

  it("comissão percentual usa alíquota de referência (não tax da operação)", () => {
    expect(
      resolveOperationCostMonthlyAmount(
        {
          category: "comissoes",
          amount: null,
          commissionPercent: 10,
        },
        { chargedRevenue: 3000, taxRatePct: 0 },
        PARTNER_COMMISSION_CTX_V2,
      ),
    ).toBe(270);
  });
});
