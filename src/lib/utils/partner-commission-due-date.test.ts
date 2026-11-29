import { describe, expect, it } from "vitest";
import {
  firstDayOfMonth,
  partnerCommissionPaymentDueDate,
} from "@/lib/utils/partner-commission-due-date";

describe("partnerCommissionPaymentDueDate", () => {
  it("dia no mês seguinte ao fato gerador", () => {
    expect(
      partnerCommissionPaymentDueDate(10, firstDayOfMonth("2026-03-15")),
    ).toBe("2026-04-10");
  });

  it("cap em fevereiro", () => {
    expect(
      partnerCommissionPaymentDueDate(31, firstDayOfMonth("2026-01-20")),
    ).toBe("2026-02-28");
  });

  it("null sem dia de pagamento", () => {
    expect(partnerCommissionPaymentDueDate(null, "2026-01-01")).toBeNull();
  });
});