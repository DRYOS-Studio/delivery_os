import { describe, expect, it } from "vitest";
import { MASK_FINANCIAL_PERCENT, MASK_MONEY_BRL } from "@/lib/financial-privacy/constants";
import {
  maskFinancialDeep,
  stringifyActivityJson,
} from "@/lib/financial-privacy/mask-financial-deep";
import {
  formatActivityFieldJson,
  formatActivitySentence,
  type ActivityFormatContext,
} from "@/lib/utils/activity-format";
import type { ActivityEventRow } from "@/lib/db/queries/activity";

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

  it("mascara desconto percent com input e fixed", () => {
    const percent = maskFinancialDeep(
      { kind: "percent", input: 7.5, amount: 75 },
      "discount",
    ) as Record<string, unknown>;
    expect(percent.input).toBe("••%");
    expect(percent.amount).toBe(MASK_MONEY_BRL);

    const fixed = maskFinancialDeep(
      { kind: "fixed", input: 123.45, amount: 123.45 },
      "discount",
    ) as Record<string, unknown>;
    expect(fixed.input).toBe(MASK_MONEY_BRL);
    expect(fixed.amount).toBe(MASK_MONEY_BRL);
  });

  it("stringifyActivityJson oculta monthly_value", () => {
    const json = stringifyActivityJson({ monthly_value: 2000 }, true);
    expect(json).toContain(MASK_MONEY_BRL);
    expect(json).not.toContain("2000");
  });
});

const ctx: ActivityFormatContext = {
  persons: {},
  frentes: {},
  operations: {},
  clients: {},
  areas: {},
  profileNames: {},
};

function row(partial: Partial<ActivityEventRow>): ActivityEventRow {
  return {
    id: "evt-1",
    createdAt: "2026-11-07T17:57:00.000Z",
    action: "updated",
    fieldKey: "discount",
    oldValue: { kind: "percent", input: 7.5, amount: 75 },
    newValue: { kind: "fixed", input: 123.45, amount: 123.45 },
    actorName: "Autor",
    actorProfileId: null,
    subjectType: "client_charge",
    subjectId: "ch-1",
    metadata: {},
    ...partial,
  };
}

describe("histórico discount mascarado", () => {
  it("modo técnico não expõe input", () => {
    const json = formatActivityFieldJson(row({}), "new", true, ctx);
    expect(json).not.toContain("7.5");
    expect(json).not.toContain("123.45");
    expect(json).toContain(MASK_MONEY_BRL);
  });

  it("modo legível não expõe input", () => {
    const sentence = formatActivitySentence(row({}), {
      ...ctx,
      financialHidden: true,
    });
    expect(sentence).not.toContain("7.5");
    expect(sentence).not.toContain("123.45");
  });
});