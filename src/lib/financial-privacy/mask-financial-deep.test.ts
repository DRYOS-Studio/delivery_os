import { describe, expect, it } from "vitest";
import { MASK_MONEY_BRL } from "@/lib/financial-privacy/constants";
import {
  maskFinancialDeep,
  stringifyActivityJson,
} from "@/lib/financial-privacy/mask-financial-deep";

describe("maskFinancialDeep", () => {
  it("mascara amount e commission_percent em objeto de custo", () => {
    const masked = maskFinancialDeep({
      category: "comissao_parceiro",
      amount: 1200,
      commission_percent: 8,
    }) as Record<string, unknown>;
    expect(masked.amount).toBe(MASK_MONEY_BRL);
    expect(masked.commission_percent).toBe("••%");
    expect(masked.category).toBe("comissao_parceiro");
  });

  it("stringifyActivityJson oculta monthly_value", () => {
    const json = stringifyActivityJson({ monthly_value: 2000 }, true);
    expect(json).toContain(MASK_MONEY_BRL);
    expect(json).not.toContain("2000");
  });
});