import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { lastDayOfYm } from "@/lib/utils/competence-month";
import {
  computeProjectedBalanceAt,
  computeProjectedCompetenceMonthWindow,
  computeRealCashFlowSummary,
  type RealCashFlowInput,
} from "@/lib/utils/real-cash-flow";
import {
  FINANCE_TIME_ZONE,
  financeCalendarToday,
  calendarDateInTimeZone,
} from "@/lib/utils/calendar-date";
import { AdminFinanceOverviewPanelClient } from "@/components/domain/AdminFinanceOverviewPanelClient";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => undefined }),
}));

const baseInput = {
  initialCashBalance: 10_000,
  initialCashDate: "2026-01-01",
  disbursements: [],
  accountsPayable: [],
  operationFinancials: [],
};

function reproCarryForwardInput(): RealCashFlowInput {
  return {
    ...baseInput,
    asOf: "2026-12-30",
    charges: [
      {
        id: "ch-overdue-500",
        operation_id: "op-1",
        status: "prevista",
        competence: "2026-12-01",
        due_date: "2026-12-20",
        amount: 500,
        discount_amount: 0,
        paid_at: null,
        paid_amount: null,
        gateway_fee: null,
        net_received: null,
        settled_at: null,
      },
      {
        id: "ch-dec-31",
        operation_id: "op-1",
        status: "prevista",
        competence: "2026-12-01",
        due_date: "2026-12-31",
        amount: 1000,
        discount_amount: 0,
        paid_at: null,
        paid_amount: null,
        gateway_fee: null,
        net_received: null,
        settled_at: null,
      },
      {
        id: "ch-jan",
        operation_id: "op-1",
        status: "prevista",
        competence: "2027-01-01",
        due_date: "2027-01-15",
        amount: 2000,
        discount_amount: 0,
        paid_at: null,
        paid_amount: null,
        gateway_fee: null,
        net_received: null,
        settled_at: null,
      },
    ],
    accountsPayable: [
      {
        id: "ap-dec",
        kind: "other",
        status: "prevista",
        competenceMonth: "2026-12-01",
        dueDate: "2026-12-31",
        amount: 9000,
        paidAt: null,
        paidAmount: null,
        description: "Conta dez",
      },
      {
        id: "ap-jan",
        kind: "other",
        status: "prevista",
        competenceMonth: "2027-01-01",
        dueDate: "2027-01-10",
        amount: 4000,
        paidAt: null,
        paidAmount: null,
        description: "Conta jan",
      },
    ],
  };
}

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

  it("exclui cobrança cancelada", () => {
    const r = computeProjectedCompetenceMonthWindow(
      {
        ...baseInput,
        charges: [
          {
            operation_id: "op-1",
            status: "cancelada",
            competence: "2026-12-01",
            due_date: "2026-12-15",
            amount: 999,
            discount_amount: 0,
            paid_at: null,
            paid_amount: null,
            gateway_fee: null,
            net_received: null,
            settled_at: null,
          },
        ],
        asOf: "2026-12-01",
      },
      "2026-12",
    );
    expect(r.events).toHaveLength(0);
  });

  it("cobrança em atraso só na competência atual (lista)", () => {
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
    expect(r.totalIn).toBe(500);

    const jan = computeProjectedCompetenceMonthWindow(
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
      "2027-01",
    );
    expect(jan.events.some((e) => e.overdue)).toBe(false);
  });

  it("carry-over para meses futuros (repro review)", () => {
    const input = reproCarryForwardInput();
    const jan = computeProjectedCompetenceMonthWindow(input, "2027-01");
    expect(jan.startBalance).toBe(2500);
    expect(jan.endBalance).toBe(500);
    expect(jan.totalIn).toBe(2000);
    expect(jan.totalOut).toBe(4000);

    const feb = computeProjectedCompetenceMonthWindow(input, "2027-02");
    expect(feb.startBalance).toBe(500);
    expect(computeProjectedBalanceAt(input, "2027-01-31")).toBe(500);
  });

  it("no último dia do mês (asOf 31/12) janeiro fecha em 500, não 8000", () => {
    const input = { ...reproCarryForwardInput(), asOf: "2026-12-31" };
    const jan = computeProjectedCompetenceMonthWindow(input, "2027-01");
    expect(jan.startBalance).toBe(2500);
    expect(jan.endBalance).toBe(500);
  });

  it("cobrança com vencimento hoje entra no encadeamento para o mês seguinte", () => {
    const input: RealCashFlowInput = {
      ...baseInput,
      asOf: "2026-12-30",
      charges: [
        {
          id: "ch-hoje",
          operation_id: "op-1",
          status: "prevista",
          competence: "2026-12-01",
          due_date: "2026-12-30",
          amount: 4750,
          discount_amount: 0,
          paid_at: null,
          paid_amount: null,
          gateway_fee: null,
          net_received: null,
          settled_at: null,
        },
      ],
      accountsPayable: [],
    };
    const dec = computeProjectedCompetenceMonthWindow(input, "2026-12");
    expect(dec.totalIn).toBeGreaterThanOrEqual(4750);
    const jan = computeProjectedCompetenceMonthWindow(input, "2027-01");
    expect(jan.startBalance).toBe(dec.endBalance);
    expect(jan.startBalance).toBe(10_000 + 4750);
  });

  it("duas cobranças atrasadas no mesmo dia somam as duas no carry-over", () => {
    const input: RealCashFlowInput = {
      ...baseInput,
      asOf: "2026-12-30",
      charges: [
        {
          id: "ch-a",
          operation_id: "op-1",
          status: "prevista",
          competence: "2026-11-01",
          due_date: "2026-12-01",
          amount: 1000,
          discount_amount: 0,
          paid_at: null,
          paid_amount: null,
          gateway_fee: null,
          net_received: null,
          settled_at: null,
        },
        {
          id: "ch-b",
          operation_id: "op-2",
          status: "prevista",
          competence: "2026-11-01",
          due_date: "2026-12-01",
          amount: 1000,
          discount_amount: 0,
          paid_at: null,
          paid_amount: null,
          gateway_fee: null,
          net_received: null,
          settled_at: null,
        },
      ],
      accountsPayable: [],
    };
    const dec = computeProjectedCompetenceMonthWindow(input, "2026-12");
    expect(dec.events.filter((e) => e.overdue)).toHaveLength(2);
    const jan = computeProjectedCompetenceMonthWindow(input, "2027-01");
    expect(jan.startBalance).toBe(dec.endBalance);
    expect(jan.startBalance).toBe(12_000);
  });

  it("comissão derivada do recebimento encadeia fechamento → abertura", () => {
    const input: RealCashFlowInput = {
      ...baseInput,
      asOf: "2026-12-30",
      charges: [],
      commissionProjection: {
        disbursementRows: [
          {
            id: "comm-1",
            amount: 150,
            paid_at: null,
            due_date: "2027-01-10",
            operation_cost_id: "oc-1",
            client_charge_id: "ch-1",
            charge_paid_at: "2027-01-05",
            commission_payment_day: 10,
          },
        ],
        paidCharges: [],
        commissionCosts: [],
        partnerPaymentDays: new Map([["partner-1", 10]]),
        commissionRules: { rulesV2Activated: false, referenceTaxPct: 6 },
      },
    };
    const jan = computeProjectedCompetenceMonthWindow(input, "2027-01");
    const feb = computeProjectedCompetenceMonthWindow(input, "2027-02");
    expect(jan.events.some((e) => e.kind === "commission")).toBe(true);
    expect(jan.endBalance).toBe(9850);
    expect(feb.startBalance).toBe(jan.endBalance);
    expect(feb.startBalance).toBe(9850);
  });

  it("comissão antes da data base não entra no fechamento nem na abertura", () => {
    const input: RealCashFlowInput = {
      initialCashBalance: 10_000,
      initialCashDate: "2026-12-15",
      disbursements: [],
      operationFinancials: [],
      asOf: "2026-12-30",
      charges: [],
      accountsPayable: [],
      commissionProjection: {
        disbursementRows: [
          {
            id: "comm-early",
            amount: 200,
            paid_at: "2026-12-06",
            due_date: null,
            operation_cost_id: "oc-1",
            client_charge_id: "ch-x",
            charge_paid_at: "2026-12-01",
            commission_payment_day: null,
          },
        ],
        paidCharges: [],
        commissionCosts: [],
        partnerPaymentDays: new Map(),
        commissionRules: { rulesV2Activated: false, referenceTaxPct: 6 },
      },
    };
    const dec = computeProjectedCompetenceMonthWindow(input, "2026-12");
    expect(dec.events.some((e) => e.kind === "commission")).toBe(false);
    const jan = computeProjectedCompetenceMonthWindow(input, "2027-01");
    expect(jan.startBalance).toBe(dec.endBalance);
    expect(jan.startBalance).toBe(10_000);
  });

  it("invariante abertura(M+1) === fechamento(M) por vários meses", () => {
    const input = reproCarryForwardInput();
    const months = ["2026-12", "2027-01", "2027-02", "2027-03"] as const;
    let prevEnd: number | null = null;
    for (const ym of months) {
      const proj = computeProjectedCompetenceMonthWindow(input, ym);
      if (prevEnd !== null) {
        expect(proj.startBalance).toBe(prevEnd);
      }
      expect(proj.endBalance).toBe(
        Math.round((proj.startBalance + proj.totalIn - proj.totalOut) * 100) /
          100,
      );
      prevEnd = proj.endBalance;
    }
  });

  it("inclui DAS e contas a pagar no mês", () => {
    const r = computeProjectedCompetenceMonthWindow(
      {
        ...baseInput,
        charges: [],
        accountsPayable: [
          {
            id: "das-nov",
            kind: "tax_das",
            status: "prevista",
            competenceMonth: "2026-11-01",
            dueDate: "2026-12-20",
            amount: 600,
            paidAt: null,
            paidAmount: null,
            description: "DAS nov",
          },
        ],
        asOf: "2026-12-01",
      },
      "2026-12",
    );
    expect(r.events.some((e) => e.kind === "das")).toBe(true);
    expect(r.totalOut).toBeGreaterThanOrEqual(600);
  });

  it("ignora movimentos antes da data base de caixa configurada", () => {
    const r = computeProjectedCompetenceMonthWindow(
      {
        initialCashBalance: 1000,
        initialCashDate: "2026-12-15",
        disbursements: [],
        operationFinancials: [],
        charges: [
          {
            operation_id: "op-1",
            status: "paga",
            competence: "2026-12-01",
            due_date: "2026-12-05",
            amount: 500,
            discount_amount: 0,
            paid_at: "2026-12-05",
            paid_amount: 500,
            gateway_fee: 0,
            net_received: 500,
            settled_at: "2026-12-05",
          },
          {
            operation_id: "op-1",
            status: "prevista",
            competence: "2026-12-01",
            due_date: "2026-12-25",
            amount: 800,
            discount_amount: 0,
            paid_at: null,
            paid_amount: null,
            gateway_fee: null,
            net_received: null,
            settled_at: null,
          },
        ],
        accountsPayable: [],
        asOf: "2026-12-20",
      },
      "2026-12",
    );
    expect(r.events.every((e) => e.date >= "2026-12-15")).toBe(true);
    expect(r.events.some((e) => e.date === "2026-12-05")).toBe(false);
  });

  it("computeRealCashFlowSummary preenche competenceMonthProjection", () => {
    const summary = computeRealCashFlowSummary({
      ...baseInput,
      charges: [],
      asOf: "2026-12-01",
      projectionCompetenceYm: "2026-12",
    });
    expect(summary.competenceMonthProjection?.competenceYm).toBe("2026-12");
    expect(summary.competenceMonthProjection?.windowEnd).toBe("2026-12-31");
    expect(summary.projected30dBalance).toBe(
      summary.competenceMonthProjection?.endBalance,
    );
  });
});

describe("financeCalendarToday America/Sao_Paulo", () => {
  it("22h BRT no dia 31 mantém competência no mês corrente", () => {
    const utc31Late = new Date("2026-12-31T22:00:00-03:00");
    expect(financeCalendarToday(utc31Late)).toBe("2026-12-31");
    expect(calendarDateInTimeZone(utc31Late, FINANCE_TIME_ZONE)).toBe(
      "2026-12-31",
    );
  });
});

describe("AdminFinanceOverviewPanelClient — hint do card", () => {
  it("mostra saldo inicial/entradas/saídas/final mesmo com DAS", () => {
    const html = renderToStaticMarkup(
      AdminFinanceOverviewPanelClient({
        competenceYm: "2026-12",
        dre: {
          competenceYm: "2026-12",
          revenue: 0,
          costs: 0,
          netProfit: 0,
          monthlyProfitGoal: 25_000,
          goalGap: 25_000,
          goalPercent: 0,
        },
        cashFlow: {
          asOf: "2026-12-15",
          balance: 10_000,
          cashIn: 0,
          cashOut: 0,
          projectedOut: 0,
          projected30dIn: 2000,
          projected30dOut: 2600,
          projected30dBalance: 9400,
          competenceMonthProjection: {
            competenceYm: "2026-12",
            windowStart: "2026-12-01",
            windowEnd: "2026-12-31",
            startBalance: 10_000,
            totalIn: 2000,
            totalOut: 2600,
            endBalance: 9400,
          },
          upcomingEvents: [
            {
              date: "2026-12-20",
              amount: 600,
              direction: "out",
              label: "DAS nov",
              kind: "das",
            },
          ],
        },
        receivablesSummary: {
          asOfDate: "2026-12-15",
          monthStart: "2026-12-01",
          monthEnd: "2026-12-31",
          toReceiveThisMonth: 0,
          receivedThisMonth: 0,
          overdueTotal: 0,
        },
        settings: {
          id: "s",
          initialCashBalance: 10_000,
          initialCashDate: "2026-01-01",
          monthlyProfitGoal: 25_000,
          notes: null,
          updatedAt: "",
        },
        alerts: [],
      }),
    );
    expect(html).toContain("Saldo inicial");
    expect(html).toContain("entradas");
    expect(html).toContain("saídas");
    expect(html).toContain("saldo final");
    expect(html).toContain("DAS");
  });
});