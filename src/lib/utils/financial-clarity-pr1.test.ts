import { describe, expect, it } from "vitest";
import { resolveNetReceived } from "@/lib/utils/client-charge-settlement";
import {
  sumOperationTaxableRevenueForMonth,
  sumTaxableRevenueByOperationForMonth,
} from "@/lib/utils/operation-taxable-revenue";
import { computeTaxMonthlyAmount } from "@/lib/utils/operation-tax";
import { buildPlannedChargesFromContract } from "@/lib/utils/generate-client-charges";
import { sumVigenteContractMonthly } from "@/lib/utils/client-financial-helpers";
import { updateClientChargePatchSchema } from "@/lib/validators/client-charge";

describe("liquidação gateway / net_received", () => {
  it("calcula líquido quando não informado explicitamente", () => {
    expect(resolveNetReceived(1000, 35, undefined)).toBe(965);
  });

  it("respeita net_received explícito", () => {
    expect(resolveNetReceived(1000, 35, 900)).toBe(900);
  });
});

describe("imposto sobre receita de cobranças do mês", () => {
  const charges = [
    {
      operation_id: "op-a",
      status: "prevista",
      competence: "2026-03-01",
      amount: 2500,
      discount_amount: 0,
    },
    {
      operation_id: "op-a",
      status: "cancelada",
      competence: "2026-03-01",
      amount: 9999,
      discount_amount: 0,
    },
  ];

  it("soma só cobranças válidas na competência", () => {
    expect(sumOperationTaxableRevenueForMonth(charges, "op-a", "2026-03")).toBe(
      2500,
    );
  });

  it("imposto 6% sobre base real, não MRR cheio", () => {
    const base = sumOperationTaxableRevenueForMonth(charges, "op-a", "2026-03");
    expect(computeTaxMonthlyAmount(base, 6)).toBe(150);
    expect(computeTaxMonthlyAmount(5000, 6)).toBe(300);
  });

  it("mês sem cobrança gera base zero", () => {
    const map = sumTaxableRevenueByOperationForMonth(charges, "2026-04");
    expect(map.get("op-a")).toBeUndefined();
    expect(computeTaxMonthlyAmount(map.get("op-a") ?? 0, 6)).toBe(0);
  });
});

describe("contratos em_teste e implantação", () => {
  it("em_teste não gera cobranças planejadas", () => {
    const rows = buildPlannedChargesFromContract(
      {
        id: "c1",
        clientId: "cl",
        operationId: null,
        status: "em_teste",
        monthlyValue: 5000,
        implementationFee: 1000,
        implementationFeeDate: null,
        implementationFeePaid: false,
        firstBillingDate: "2026-01-01",
        startDate: "2026-01-01",
        endDate: null,
        paymentDayOfMonth: 10,
      },
      null,
      3,
    );
    expect(rows).toHaveLength(0);
  });

  it("implementation_fee_date define vencimento da implantação", () => {
    const rows = buildPlannedChargesFromContract(
      {
        id: "c1",
        clientId: "cl",
        operationId: null,
        status: "vigente",
        monthlyValue: 0,
        implementationFee: 800,
        implementationFeeDate: "2025-11-20",
        implementationFeePaid: false,
        firstBillingDate: "2026-01-15",
        startDate: "2025-11-01",
        endDate: null,
        paymentDayOfMonth: 15,
      },
      null,
      1,
    );
    const impl = rows.find((r) => r.charge_type === "implantacao");
    expect(impl?.due_date).toBe("2025-11-20");
    expect(impl?.competence).toBe("2025-11-01");
  });

  it("em_teste não entra na soma de contratos vigentes", () => {
    const total = sumVigenteContractMonthly([
      { status: "em_teste", monthlyValue: 5000 },
      { status: "vigente", monthlyValue: 3000 },
    ]);
    expect(total).toBe(3000);
  });
});

describe("update_client_charge patch parcial", () => {
  it("aceita só competência e vencimento", () => {
    const parsed = updateClientChargePatchSchema.safeParse({
      competence: "2026-02-01",
      due_date: "2026-02-10",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejeita vencimento antes da competência", () => {
    const parsed = updateClientChargePatchSchema.safeParse({
      competence: "2026-02-01",
      due_date: "2026-01-31",
    });
    expect(parsed.success).toBe(false);
  });
});