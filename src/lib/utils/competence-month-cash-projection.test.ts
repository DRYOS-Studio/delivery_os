import { describe, expect, it } from "vitest";
import { lastDayOfYm } from "@/lib/utils/competence-month";
import {
  computeCashBalanceThrough,
  computeProjectedCompetenceMonthWindow,
  computeRealCashFlowSummary,
} from "@/lib/utils/real-cash-flow";

const baseInput = {
  initialCashBalance: 10_000,
  initialCashDate: "2026-01-01",
  disbursements: [],
  accountsPayable: [],
  operationFinancials: [],
};

describe("projeção de caixa por competência", () => {
  it("inclui vencimento no último dia do mês (dia 31)", () => {
    const ym = "2027-01";
    const r = computeProjectedCompetenceMonthWindow(
      {
        ...baseInput,
        charges: [
          {
            operation_id: "op-1",
            client_name: "Cliente Alpha",
            status: "prevista",
            competence: "2027-01-01",
            due_date: "2027-01-31",
            amount: 3000,
            discount_amount: 0,
            paid_at: null,
            paid_amount: null,
            gateway_fee: null,
            net_received: null,
            settled_at: null,
          },
        ],
        asOf: "2026-12-26",
      },
      ym,
    );
    expect(r.windowEnd).toBe(lastDayOfYm(ym));
    expect(r.events.some((e) => e.date === "2027-01-31")).toBe(true);
    expect(r.totalIn).toBe(3000);
    expect(r.endBalance).toBe(r.startBalance + r.totalIn);
  });

  it("janeiro com 28 dias em ano não bissexto", () => {
    const r = computeProjectedCompetenceMonthWindow(
      {
        ...baseInput,
        charges: [
          {
            operation_id: "op-1",
            status: "prevista",
            competence: "2026-02-01",
            due_date: "2026-02-28",
            amount: 100,
            discount_amount: 0,
            paid_at: null,
            paid_amount: null,
            gateway_fee: null,
            net_received: null,
            settled_at: null,
          },
        ],
        asOf: "2026-01-15",
      },
      "2026-02",
    );
    expect(r.windowEnd).toBe("2026-02-28");
    expect(r.events[0]?.date).toBe("2026-02-28");
  });

  it("cobrança em atraso entra na competência atual como pendência", () => {
    const r = computeProjectedCompetenceMonthWindow(
      {
        ...baseInput,
        charges: [
          {
            operation_id: "op-1",
            status: "prevista",
            competence: "2026-12-01",
            due_date: "2026-12-10",
            amount: 500,
            discount_amount: 0,
            paid_at: null,
            paid_amount: null,
            gateway_fee: null,
            net_received: null,
            settled_at: null,
          },
        ],
        asOf: "2026-12-26",
      },
      "2026-12",
    );
    const overdue = r.events.find((e) => e.overdue);
    expect(overdue?.amount).toBe(500);
    expect(overdue?.direction).toBe("in");
    expect(r.totalIn).toBe(500);
  });

  it("competência passada não puxa atrasada vencida em mês anterior", () => {
    const r = computeProjectedCompetenceMonthWindow(
      {
        ...baseInput,
        charges: [
          {
            operation_id: "op-1",
            status: "prevista",
            competence: "2026-10-01",
            due_date: "2026-10-05",
            amount: 800,
            discount_amount: 0,
            paid_at: null,
            paid_amount: null,
            gateway_fee: null,
            net_received: null,
            settled_at: null,
          },
        ],
        asOf: "2026-12-26",
      },
      "2026-11",
    );
    expect(r.events).toHaveLength(0);
    expect(r.totalIn).toBe(0);
  });

  it("mantém liquidação paga no meio do mês na lista", () => {
    const r = computeProjectedCompetenceMonthWindow(
      {
        ...baseInput,
        charges: [
          {
            operation_id: "op-1",
            status: "paga",
            competence: "2026-12-01",
            due_date: "2026-12-10",
            amount: 1000,
            discount_amount: 0,
            paid_at: "2026-12-05",
            paid_amount: 1000,
            gateway_fee: 0,
            net_received: 1000,
            settled_at: "2026-12-05",
          },
        ],
        asOf: "2026-12-26",
      },
      "2026-12",
    );
    expect(r.events).toHaveLength(1);
    expect(r.events[0]?.label).toContain("Liquidação");
    expect(r.totalIn).toBe(1000);
  });

  it("saldo inicial é caixa acumulado até o dia anterior ao mês", () => {
    const input = {
      ...baseInput,
      charges: [
        {
          operation_id: "op-1",
          status: "paga",
          competence: "2026-11-01",
          due_date: "2026-11-10",
          amount: 2000,
          discount_amount: 0,
          paid_at: "2026-11-10",
          paid_amount: 2000,
          gateway_fee: 0,
          net_received: 2000,
          settled_at: "2026-11-10",
        },
      ],
      asOf: "2026-12-15",
    };
    const expected = computeCashBalanceThrough(input, "2026-11-30");
    const r = computeProjectedCompetenceMonthWindow(input, "2026-12");
    expect(r.startBalance).toBe(expected);
    expect(r.endBalance).toBe(
      Math.round((r.startBalance + r.totalIn - r.totalOut) * 100) / 100,
    );
  });

  it("computeRealCashFlowSummary preenche competenceMonthProjection na visão financeiro", () => {
    const summary = computeRealCashFlowSummary({
      ...baseInput,
      charges: [],
      asOf: "2026-12-01",
      projectionCompetenceYm: "2026-12",
    });
    expect(summary.competenceMonthProjection?.competenceYm).toBe("2026-12");
    expect(summary.competenceMonthProjection?.windowEnd).toBe("2026-12-31");
    expect(summary.projected30dBalance).toBe(summary.competenceMonthProjection?.endBalance);
  });
});