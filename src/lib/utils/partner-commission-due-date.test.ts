import { describe, expect, it } from "vitest";
import {
  partnerCommissionDueDate,
  partnerCommissionDueDateOrFallback,
} from "./partner-commission-due-date";

describe("partnerCommissionDueDate", () => {
  it("vence no mês seguinte ao pagamento da cobrança (ex. 15/11 → 10/12)", () => {
    expect(partnerCommissionDueDate(10, "2025-11-01")).toBe("2025-12-10");
    expect(partnerCommissionDueDate(10, "2025-11-15")).toBe("2025-12-10");
  });

  it("ajusta dia 31 para o último dia do mês de vencimento", () => {
    expect(partnerCommissionDueDate(31, "2025-01-01")).toBe("2025-02-28");
    expect(partnerCommissionDueDate(31, "2024-01-01")).toBe("2024-02-29");
  });

  it("sem dia de pagamento retorna null", () => {
    expect(partnerCommissionDueDate(null, "2025-11-01")).toBeNull();
    expect(partnerCommissionDueDate(10, null)).toBeNull();
  });

  it("fallback sem dia cai no dia 1 do mês seguinte", () => {
    expect(partnerCommissionDueDateOrFallback(null, "2025-11-15")).toBe(
      "2025-12-01",
    );
  });

  it("dia 30 em fevereiro após cobrança de janeiro", () => {
    expect(partnerCommissionDueDate(30, "2025-01-10")).toBe("2025-02-28");
  });
});