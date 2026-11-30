import { describe, expect, it } from "vitest";
import {
  commissionAmountOnClientPayment,
  roundMoney2,
} from "./commission-on-charge-payment";

describe("commissionAmountOnClientPayment", () => {
  it("aplica % sobre valor pago menos imposto", () => {
    const v = commissionAmountOnClientPayment(1000, 10, 20);
    expect(v).toBe(80);
  });

  it("sem imposto usa valor integral", () => {
    expect(commissionAmountOnClientPayment(500, 5, 0)).toBe(25);
  });
});

describe("roundMoney2", () => {
  it("arredonda centavos", () => {
    expect(roundMoney2(10.555)).toBe(10.56);
  });
});