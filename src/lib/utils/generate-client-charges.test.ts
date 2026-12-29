import { describe, expect, it } from "vitest";
import {
  buildPlannedChargesFromContract,
  mergeIdempotentPlannedCharges,
  plannedChargeKey,
  type PlannedClientChargeInsert,
} from "@/lib/utils/generate-client-charges";

const contractBase = {
  id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  clientId: "11111111-1111-4111-8111-111111111111",
  operationId: null as string | null,
  status: "vigente" as const,
  monthlyValue: 3000,
  implementationFee: 1000,
  implementationFeeDate: null as string | null,
  implementationFeePaid: false,
  firstBillingDate: "2026-01-15",
  startDate: "2026-01-01",
  endDate: null,
  paymentDayOfMonth: 10,
};

describe("buildPlannedChargesFromContract", () => {
  it("propaga operation_id nas linhas planejadas", () => {
    const opId = "22222222-2222-4222-8222-222222222222";
    const rows = buildPlannedChargesFromContract(
      { ...contractBase, operationId: opId },
      opId,
      2,
    );
    expect(rows.every((r) => r.operation_id === opId)).toBe(true);
  });

  it("não gera cobranças quando contrato está aguardando assinatura", () => {
    const rows = buildPlannedChargesFromContract(
      { ...contractBase, status: "aguardando_assinatura" },
      null,
      12,
    );
    expect(rows).toEqual([]);
  });

  it("gera implantação e 12 mensalidades com vencimento no dia do contrato", () => {
    const rows = buildPlannedChargesFromContract(contractBase, null, 12);
    const impl = rows.find((r) => r.charge_type === "implantacao");
    expect(impl?.amount).toBe(1000);
    expect(impl?.due_date).toBe("2026-01-15");
    const monthly = rows.filter((r) => r.charge_type === "mensalidade");
    expect(monthly).toHaveLength(12);
    expect(monthly[0]?.due_date).toBe("2026-01-15");
    expect(monthly[1]?.due_date).toBe("2026-02-10");
    expect(monthly[0]?.amount).toBe(3000);
  });

  it("idempotência: mesclar não duplica chave contrato+tipo+competência", () => {
    const first = buildPlannedChargesFromContract(contractBase, null, 3);
    const second = buildPlannedChargesFromContract(contractBase, null, 6);
    const merged = mergeIdempotentPlannedCharges(first, second);
    const keys = new Set(merged.map(plannedChargeKey));
    expect(keys.size).toBe(merged.length);
    expect(merged.filter((r) => r.charge_type === "mensalidade")).toHaveLength(6);
  });

  it("respeita end_date no vencimento (não gera mensalidade após fim)", () => {
    const rows = buildPlannedChargesFromContract(
      {
        ...contractBase,
        firstBillingDate: "2026-10-26",
        startDate: "2026-10-25",
        endDate: "2027-04-24",
        paymentDayOfMonth: 26,
        implementationFee: 0,
        monthlyValue: 500,
      },
      null,
      12,
    );
    const monthly = rows.filter((r) => r.charge_type === "mensalidade");
    expect(monthly.map((r) => r.due_date)).toEqual([
      "2026-10-26",
      "2026-11-26",
      "2026-12-26",
      "2027-01-26",
      "2027-02-26",
      "2027-03-26",
    ]);
  });

  it("months_ahead limita competências a partir da 1ª cobrança", () => {
    const rows = buildPlannedChargesFromContract(
      {
        ...contractBase,
        firstBillingDate: "2026-10-26",
        startDate: "2026-10-25",
        endDate: "2027-04-24",
        paymentDayOfMonth: 26,
        implementationFee: 0,
        monthlyValue: 500,
      },
      null,
      6,
    );
    expect(
      rows.filter((r) => r.charge_type === "mensalidade").map((r) => r.due_date),
    ).toHaveLength(6);
  });

  it("implantação quitada no contrato nasce como paga", () => {
    const rows = buildPlannedChargesFromContract(
      { ...contractBase, implementationFeePaid: true },
      null,
      1,
    );
    const impl = rows.find((r) => r.charge_type === "implantacao");
    expect(impl?.status).toBe("paga");
    expect(impl?.paid_amount).toBe(1000);
  });

  it("dia 30 em fevereiro comum cai no último dia (28)", () => {
    const rows = buildPlannedChargesFromContract(
      {
        ...contractBase,
        firstBillingDate: "2026-01-30",
        startDate: "2026-01-01",
        paymentDayOfMonth: 30,
        implementationFee: 0,
        monthlyValue: 500,
      },
      null,
      3,
    );
    const monthly = rows
      .filter((r) => r.charge_type === "mensalidade")
      .map((r) => r.due_date);
    expect(monthly).toEqual(["2026-01-30", "2026-02-28", "2026-03-30"]);
  });

  it("dia 30 em fevereiro bissexto cai no dia 29", () => {
    const rows = buildPlannedChargesFromContract(
      {
        ...contractBase,
        firstBillingDate: "2028-01-30",
        startDate: "2028-01-01",
        paymentDayOfMonth: 30,
        implementationFee: 0,
        monthlyValue: 500,
      },
      null,
      3,
    );
    const monthly = rows
      .filter((r) => r.charge_type === "mensalidade")
      .map((r) => r.due_date);
    expect(monthly).toEqual(["2028-01-30", "2028-02-29", "2028-03-30"]);
  });

  it("dia 30 em meses com 30 dias mantém o vencimento no dia 30", () => {
    const rows = buildPlannedChargesFromContract(
      {
        ...contractBase,
        firstBillingDate: "2026-03-30",
        startDate: "2026-03-01",
        paymentDayOfMonth: 30,
        implementationFee: 0,
        monthlyValue: 500,
      },
      null,
      2,
    );
    const monthly = rows
      .filter((r) => r.charge_type === "mensalidade")
      .map((r) => r.due_date);
    expect(monthly).toEqual(["2026-03-30", "2026-04-30"]);
  });
});

describe("plannedChargeKey", () => {
  it("formato estável", () => {
    const row: PlannedClientChargeInsert = {
      client_id: "a",
      client_contract_id: "b",
      operation_id: null,
      charge_type: "mensalidade",
      competence: "2026-02-01",
      due_date: "2026-02-10",
      amount: 1,
      status: "prevista",
      paid_at: null,
      paid_amount: null,
      notes: null,
    };
    expect(plannedChargeKey(row)).toBe("b:mensalidade:2026-02-01");
  });
});
