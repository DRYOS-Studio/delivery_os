import { describe, expect, it, vi } from "vitest";
import { timingSafeEqual } from "node:crypto";
import {
  computeRealCashFlowSummary,
  computeProjected30dWindow,
} from "@/lib/utils/real-cash-flow";
import {
  collectOperationIdsForDreCompetence,
  computeDreCompetenceSummary,
  sumDreOverheadAccountsPayable,
} from "@/lib/utils/dre-competence";
import { monthlyAmountForCompetence } from "@/lib/utils/contract-price-steps";
import { buildPlannedChargesFromContract } from "@/lib/utils/generate-client-charges";
import { dasDueDateForPaymentMonth } from "@/lib/utils/competence-month";
import {
  generateLiabilityPayableForMonth,
} from "@/lib/db/queries/financial-liabilities";
import {
  processAsaasWebhook,
  validateAsaasAccessToken,
} from "@/lib/integrations/asaas-webhook";
import { financialSettingsSchema } from "@/lib/validators/financial-settings";

describe("projeção 30 dias — DAS dia 20", () => {
  it("inclui DAS estimado no dia 20 mesmo com asOf antes do vencimento", () => {
    const asOf = "2026-03-10";
    const summary = computeRealCashFlowSummary({
      initialCashBalance: 0,
      initialCashDate: null,
      charges: [
        {
          operation_id: "op-1",
          status: "paga",
          competence: "2026-02-01",
          due_date: "2026-02-10",
          amount: 10_000,
          discount_amount: 0,
          paid_at: "2026-02-10",
          paid_amount: 10_000,
          gateway_fee: 0,
          net_received: 10_000,
          settled_at: "2026-02-12",
        },
      ],
      disbursements: [],
      accountsPayable: [],
      operationFinancials: [{ operation_id: "op-1", tax_rate_pct: 6 }],
      asOf,
    });
    const dasEvent = summary.upcomingEvents.find((e) => e.kind === "das");
    expect(dasEvent?.date).toBe(dasDueDateForPaymentMonth("2026-03"));
    expect(dasEvent?.amount).toBe(600);
    expect(summary.projected30dOut).toBeGreaterThanOrEqual(600);
  });
});

describe("DRE competência — operação encerrada retroativa", () => {
  it("mantém custos e imposto na mesma competência da receita", () => {
    const charges = [
      {
        operation_id: "op-closed",
        status: "paga",
        competence: "2026-02-01",
        amount: 10_000,
        discount_amount: 0,
      },
    ];
    const breakdownClosed = {
      fixedCost: 2_000,
      categorySubtotals: {},
      adHocMonthly: 2_000,
      adHocOnceTotal: 0,
      adHocItems: [],
      allocations: [],
      allocationsTotal: 1_000,
      taxRatePct: 6,
      taxMonthlyAmount: 600,
      totalMonthly: 3_600,
      chargedRevenue: 10_000,
    };
    const inflated = computeDreCompetenceSummary({
      competenceYm: "2026-02",
      charges,
      operationBreakdowns: new Map(),
      monthlyProfitGoal: 25_000,
    });
    expect(inflated.revenue).toBe(10_000);
    expect(inflated.netProfit).toBe(10_000);

    const ids = collectOperationIdsForDreCompetence({
      competenceYm: "2026-02",
      activeOperationIds: new Set(),
      charges,
      costOperationIdsInMonth: new Set(["op-closed"]),
      commissionOperationIdsInMonth: new Set(),
    });
    expect(ids.has("op-closed")).toBe(true);

    const consistent = computeDreCompetenceSummary({
      competenceYm: "2026-02",
      charges,
      operationBreakdowns: new Map([["op-closed", breakdownClosed]]),
      monthlyProfitGoal: 25_000,
    });
    expect(consistent.costs).toBe(3_600);
    expect(consistent.netProfit).toBe(6_400);
  });
});

describe("DRE competência — despesas avulsas em accounts_payable", () => {
  it("abate lucro sem duplicar operation_cost nem DAS", () => {
    const overhead = sumDreOverheadAccountsPayable(
      [
        {
          amount: 800,
          competenceMonth: "2026-03-01",
          status: "prevista",
          operationCostId: null,
          kind: "manual",
        },
        {
          amount: 500,
          competenceMonth: "2026-03-01",
          status: "prevista",
          operationCostId: "cost-1",
          kind: "operation_cost",
        },
        {
          amount: 400,
          competenceMonth: "2026-03-01",
          status: "prevista",
          operationCostId: null,
          kind: "tax_das",
        },
      ],
      "2026-03",
    );
    expect(overhead).toBe(800);

    const dre = computeDreCompetenceSummary({
      competenceYm: "2026-03",
      charges: [
        {
          operation_id: "op-1",
          status: "prevista",
          competence: "2026-03-01",
          amount: 20_000,
          discount_amount: 0,
        },
      ],
      operationBreakdowns: new Map([
        [
          "op-1",
          {
            fixedCost: 2_000,
            categorySubtotals: {},
            adHocMonthly: 2_000,
            adHocOnceTotal: 0,
            adHocItems: [],
            allocations: [],
            allocationsTotal: 0,
            taxRatePct: 6,
            taxMonthlyAmount: 1_200,
            totalMonthly: 3_200,
            chargedRevenue: 20_000,
          },
        ],
      ]),
      overheadAccountsPayable: overhead,
      monthlyProfitGoal: 25_000,
    });
    expect(dre.costs).toBe(4_000);
    expect(dre.netProfit).toBe(16_000);
  });
});

describe("termômetro meta R$ 25k", () => {
  it("calcula % atingido e gap", () => {
    const dre = computeDreCompetenceSummary({
      competenceYm: "2026-03",
      charges: [
        {
          operation_id: "op-1",
          status: "prevista",
          competence: "2026-03-01",
          amount: 50_000,
          discount_amount: 0,
        },
      ],
      operationBreakdowns: new Map([
        [
          "op-1",
          {
            fixedCost: 10_000,
            categorySubtotals: {},
            adHocMonthly: 10_000,
            adHocOnceTotal: 0,
            adHocItems: [],
            allocations: [],
            allocationsTotal: 5_000,
            taxRatePct: 6,
            taxMonthlyAmount: 3_000,
            totalMonthly: 18_000,
            chargedRevenue: 50_000,
          },
        ],
      ]),
      monthlyProfitGoal: 25_000,
    });
    expect(dre.netProfit).toBe(32_000);
    expect(dre.goalPercent).toBe(128);
    expect(dre.goalGap).toBe(-7_000);
  });
});

describe("degraus de contrato", () => {
  it("usa mensalidade vigente na competência", () => {
    expect(
      monthlyAmountForCompetence("2026-04-01", 5000, [
        { effectiveFrom: "2026-01-01", monthlyAmount: 5000 },
        { effectiveFrom: "2026-04-01", monthlyAmount: 6200 },
      ]),
    ).toBe(6200);
    const rows = buildPlannedChargesFromContract(
      {
        id: "c1",
        clientId: "cl",
        operationId: null,
        status: "vigente",
        monthlyValue: 5000,
        implementationFee: 0,
        implementationFeeDate: null,
        implementationFeePaid: false,
        firstBillingDate: "2026-01-01",
        startDate: "2026-01-01",
        endDate: null,
        paymentDayOfMonth: 10,
      },
      null,
      5,
      [
        { effectiveFrom: "2026-03-01", monthlyAmount: 5500 },
        { effectiveFrom: "2026-05-01", monthlyAmount: 6000 },
      ],
    );
    const mar = rows.find((r) => r.competence === "2026-03-01");
    const may = rows.find((r) => r.competence === "2026-05-01");
    expect(mar?.amount).toBe(5500);
    expect(may?.amount).toBe(6000);
  });
});

describe("parcela de passivo idempotente", () => {
  it("não reinsere quando já existe", async () => {
    const insert = vi.fn();
    const client = {
      from: (table: string) => {
        if (table === "financial_liabilities") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () =>
                  Promise.resolve({
                    data: {
                      id: "l1",
                      name: "Empréstimo",
                      creditor: "Banco",
                      kind: "emprestimo",
                      original_amount: 10_000,
                      remaining_balance: 5000,
                      monthly_interest_rate: null,
                      total_installments: 10,
                      remaining_installments: 5,
                      installment_amount: 1000,
                      due_day: 15,
                      start_date: null,
                      status: "ativo",
                      notes: null,
                      created_at: "",
                      updated_at: "",
                    },
                    error: null,
                  }),
              }),
            }),
          };
        }
        if (table === "accounts_payable") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  neq: () => ({
                    maybeSingle: () =>
                      Promise.resolve({ data: { id: "ap-1" }, error: null }),
                  }),
                }),
              }),
            }),
            insert,
          };
        }
        throw new Error(table);
      },
    };
    const r = await generateLiabilityPayableForMonth(
      "l1",
      "2026-04-01",
      client as never,
    );
    expect(r.skippedReason).toBe("already_exists");
    expect(insert).not.toHaveBeenCalled();
  });
});

describe("webhook Asaas", () => {
  it("rejeita token inválido", () => {
    expect(validateAsaasAccessToken("wrong", "secret")).toBe(false);
    expect(validateAsaasAccessToken("secret", "secret")).toBe(true);
    const a = Buffer.from("secret");
    const b = Buffer.from("secret");
    expect(timingSafeEqual(a, b)).toBe(true);
  });

  it("idempotência por event_id", async () => {
    const client = {
      from: (table: string) => {
        if (table === "asaas_webhook_events") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () =>
                  Promise.resolve({ data: { id: "log-1" }, error: null }),
              }),
            }),
            insert: vi.fn(),
          };
        }
        throw new Error(table);
      },
    };
    const res = await processAsaasWebhook(
      { id: "evt-1", event: "PAYMENT_RECEIVED" },
      client as never,
    );
    expect(res).toEqual({ httpStatus: 200, duplicate: true });
  });

  it("baixa automática com taxas e settled_at", async () => {
    const update = vi.fn();
    let chargeReads = 0;
    const client = {
      from: (table: string) => {
        if (table === "asaas_webhook_events") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () => Promise.resolve({ data: null, error: null }),
              }),
            }),
            insert: vi.fn().mockResolvedValue({ error: null }),
          };
        }
        if (table === "client_charges") {
          const chargeRow = {
            status: "prevista",
            paid_amount: null,
            paid_at: null,
            gateway_fee: null,
            net_received: null,
            settled_at: null,
            asaas_payment_id: null,
          };
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () => {
                  chargeReads += 1;
                  if (chargeReads === 1) {
                    return Promise.resolve({
                      data: null,
                      error: null,
                    });
                  }
                  if (chargeReads === 2) {
                    return Promise.resolve({
                      data: { id: "30000000-0000-4000-8000-000000000001" },
                      error: null,
                    });
                  }
                  return Promise.resolve({ data: null, error: null });
                },
                single: () =>
                  Promise.resolve({
                    data: chargeRow,
                    error: null,
                  }),
              }),
            }),
            update: (patch: unknown) => ({
              eq: () => {
                update(patch);
                return Promise.resolve({ error: null });
              },
            }),
          };
        }
        throw new Error(table);
      },
    };
    const res = await processAsaasWebhook(
      {
        id: "evt-2",
        event: "PAYMENT_CONFIRMED",
        payment: {
          id: "pay_asaas",
          externalReference: "30000000-0000-4000-8000-000000000001",
          value: 1000,
          netValue: 965,
          paymentDate: "2026-03-01",
          creditDate: "2026-03-05",
        },
      },
      client as never,
    );
    expect(res).toEqual({ httpStatus: 200, duplicate: false });
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "paga",
        gateway_fee: 35,
        net_received: 965,
        settled_at: "2026-03-05",
        asaas_payment_id: "pay_asaas",
      }),
    );
  });

  it("cobrança já paga só preenche liquidação", async () => {
    const update = vi.fn();
    const client = {
      from: (table: string) => {
        if (table === "asaas_webhook_events") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () => Promise.resolve({ data: null, error: null }),
              }),
            }),
            insert: vi.fn().mockResolvedValue({ error: null }),
          };
        }
        if (table === "client_charges") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () =>
                  Promise.resolve({
                    data: { id: "30000000-0000-4000-8000-000000000002" },
                    error: null,
                  }),
                single: () =>
                  Promise.resolve({
                    data: {
                      status: "paga",
                      paid_amount: 500,
                      paid_at: "2026-01-10",
                      gateway_fee: null,
                      net_received: null,
                      settled_at: null,
                      asaas_payment_id: null,
                    },
                    error: null,
                  }),
              }),
            }),
            update: (patch: unknown) => ({
              eq: () => {
                update(patch);
                return Promise.resolve({ error: null });
              },
            }),
          };
        }
        throw new Error(table);
      },
    };
    await processAsaasWebhook(
      {
        id: "evt-3",
        event: "PAYMENT_RECEIVED",
        payment: {
          id: "pay_x",
          externalReference: "30000000-0000-4000-8000-000000000002",
          value: 500,
          netValue: 480,
          creditDate: "2026-01-12",
        },
      },
      client as never,
    );
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        gateway_fee: 20,
        net_received: 480,
        settled_at: "2026-01-12",
        asaas_payment_id: "pay_x",
      }),
    );
    const patch = update.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(patch.status).toBeUndefined();
    expect(patch.paid_at).toBeUndefined();
  });
});

describe("monthly_profit_goal no settings", () => {
  it("aceita meta na validação", () => {
    const parsed = financialSettingsSchema.safeParse({
      monthly_profit_goal: 25000,
    });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.monthly_profit_goal).toBe(25000);
  });
});

describe("computeProjected30dWindow isolado", () => {
  it("soma entradas previstas por due_date", () => {
    const r = computeProjected30dWindow(
      {
        initialCashBalance: 0,
        initialCashDate: null,
        charges: [
          {
            operation_id: null,
            status: "prevista",
            competence: "2026-03-01",
            due_date: "2026-03-15",
            amount: 2000,
            discount_amount: 0,
            paid_at: null,
            paid_amount: null,
            gateway_fee: null,
            net_received: null,
            settled_at: null,
          },
        ],
        disbursements: [],
        accountsPayable: [],
        operationFinancials: [],
        asOf: "2026-03-01",
      },
      1000,
    );
    expect(r.projected30dIn).toBe(2000);
    expect(r.projected30dBalance).toBe(3000);
  });
});