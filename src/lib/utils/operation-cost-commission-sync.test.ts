import { describe, expect, it } from "vitest";
import { shouldRecalculatePartnerCommissionPendings } from "@/lib/utils/operation-cost-commission-sync";

describe("shouldRecalculatePartnerCommissionPendings", () => {
  const base = {
    category: "comissoes" as const,
    commission_mode: "percent" as const,
    commission_percent: 10,
    amount: null as number | null,
  };

  it("ignora custo que não é comissão", () => {
    expect(
      shouldRecalculatePartnerCommissionPendings(
        { ...base, category: "time" },
        { ...base, category: "time", label: "x" } as never,
      ),
    ).toBe(false);
  });

  it("dispara quando percentual muda", () => {
    expect(
      shouldRecalculatePartnerCommissionPendings(base, {
        ...base,
        commission_percent: 12,
      }),
    ).toBe(true);
  });

  it("não dispara quando só label mudaria (mesmos campos de comissão)", () => {
    expect(shouldRecalculatePartnerCommissionPendings(base, base)).toBe(false);
  });
});