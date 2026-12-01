import { describe, expect, it } from "vitest";
import {
  commissionAmountOnClientPayment,
  roundMoney2,
} from "./commission-on-charge-payment";

describe("commissionAmountOnClientPayment", () => {
  it("usa alíquota de referência 6% na base, não o imposto da operação", () => {
    const v = commissionAmountOnClientPayment(1000, 10, 20);
    expect(v).toBe(94);
  });

  it("com tax_rate_pct 0 na operação ainda desconta 6% de referência", () => {
    expect(commissionAmountOnClientPayment(500, 5, 0)).toBe(23.5);
  });
});

describe("roundMoney2", () => {
  it("arredonda centavos", () => {
    expect(roundMoney2(10.555)).toBe(10.56);
  });
});