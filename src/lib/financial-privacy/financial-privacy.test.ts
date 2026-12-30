import { describe, expect, it } from "vitest";
import { MASK_FINANCIAL_PERCENT, MASK_MONEY_BRL } from "@/lib/financial-privacy/constants";
import {
  formatFinancialPercent,
  formatFinancialPercentWhole,
  parseFinancialPercentInput,
} from "@/lib/utils/financial-percent";
import { formatMoneyBR } from "@/lib/utils/money";

describe("formatMoneyBR privacy", () => {
  it("formata moeda quando visível", () => {
    expect(formatMoneyBR(1234.5, { hidden: false })).toBe("R$\u00a01.234,50");
  });

  it("mascara moeda quando oculto", () => {
    expect(formatMoneyBR(1234.5, { hidden: true })).toBe(MASK_MONEY_BRL);
    expect(formatMoneyBR(0, { hidden: true })).toBe(MASK_MONEY_BRL);
  });

  it("mantém em dash valores nulos", () => {
    expect(formatMoneyBR(null, { hidden: true })).toBe("—");
  });
});

describe("formatFinancialPercent privacy", () => {
  it("mascara percentual financeiro", () => {
    expect(formatFinancialPercent(40.25, { hidden: true })).toBe(
      MASK_FINANCIAL_PERCENT,
    );
    expect(formatFinancialPercentWhole(12, { hidden: true })).toBe(
      MASK_FINANCIAL_PERCENT,
    );
  });

  it("formata percentual quando visível", () => {
    expect(formatFinancialPercent(40.25)).toBe("40,3%");
    expect(formatFinancialPercentWhole(12)).toBe("12%");
  });
});

describe("parseFinancialPercentInput", () => {
  it("aceita ponto e vírgula", () => {
    expect(parseFinancialPercentInput("6.5")).toEqual({
      kind: "ok",
      value: 6.5,
    });
    expect(parseFinancialPercentInput("6,5")).toEqual({
      kind: "ok",
      value: 6.5,
    });
  });

  it("vazio vira null", () => {
    expect(parseFinancialPercentInput("")).toEqual({ kind: "empty" });
    expect(parseFinancialPercentInput("  ")).toEqual({ kind: "empty" });
  });

  it("inválido não vira número", () => {
    expect(parseFinancialPercentInput("abc")).toEqual({ kind: "invalid" });
  });

  it("aceita .5 e ,5 como meio percentual", () => {
    expect(parseFinancialPercentInput(".5")).toEqual({ kind: "ok", value: 0.5 });
    expect(parseFinancialPercentInput(",5")).toEqual({ kind: "ok", value: 0.5 });
  });
});