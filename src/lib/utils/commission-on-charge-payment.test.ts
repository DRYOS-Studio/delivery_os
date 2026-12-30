import { describe, expect, it } from "vitest";
import {
  commissionAmountOnClientPayment,
  roundMoney2,
} from "./commission-on-charge-payment";

describe("commissionAmountOnClientPayment", () => {
  it("após virada v2 usa 10% de referência na base (2.000 × 90% × 10% = 180)", () => {
    expect(
      commissionAmountOnClientPayment(2000, 10, 20, {
        rulesV2Activated: true,
      }),
    ).toBe(180);
  });

  it("antes da virada mantém 6% de referência na base", () => {
    const v = commissionAmountOnClientPayment(1000, 10, 20, {
      rulesV2Activated: false,
    });
    expect(v).toBe(94);
  });

  it("com tax_rate_pct 0 na operação ainda desconta só a referência", () => {
    expect(
      commissionAmountOnClientPayment(500, 5, 0, { rulesV2Activated: true }),
    ).toBe(22.5);
  });
});

describe("roundMoney2", () => {
  it("arredonda centavos", () => {
    expect(roundMoney2(10.555)).toBe(10.56);
  });
});