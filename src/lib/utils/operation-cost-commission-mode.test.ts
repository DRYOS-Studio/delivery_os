import { describe, expect, it } from "vitest";
import {
  isAutoFixedMonthlyCommissionCost,
  isAutoPercentCommissionCost,
  isLegacyManualCommissionAmountCost,
} from "@/lib/utils/operation-cost-commission-mode";

describe("operation cost commission mode", () => {
  it("percent explícito gera repasse %", () => {
    expect(
      isAutoPercentCommissionCost({
        category: "comissoes",
        commissionPercent: 10,
        amount: null,
        commissionMode: "percent",
      }),
    ).toBe(true);
  });

  it("fixo mensal explícito gera repasse fixo", () => {
    expect(
      isAutoFixedMonthlyCommissionCost({
        category: "comissoes",
        commissionPercent: null,
        amount: 250,
        commissionMode: "fixed_monthly",
      }),
    ).toBe(true);
  });

  it("legado amount sem modo não gera repasse auto", () => {
    expect(
      isLegacyManualCommissionAmountCost({
        category: "comissoes",
        commissionPercent: null,
        amount: 250,
        commissionMode: null,
      }),
    ).toBe(true);
    expect(
      isAutoFixedMonthlyCommissionCost({
        category: "comissoes",
        commissionPercent: null,
        amount: 250,
        commissionMode: null,
      }),
    ).toBe(false);
  });
});