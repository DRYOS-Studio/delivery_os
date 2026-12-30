import { describe, expect, it, vi } from "vitest";
import {
  computeRealCashFlowSummary,
  estimatedDasCashOutflows,
  taxDasCompetencesWithRealGuide,
} from "@/lib/utils/real-cash-flow";
import { financialSettingsSchema } from "@/lib/validators/financial-settings";
import {
  accountPayableCategory,
  createAccountPayableSchema,
} from "@/lib/validators/account-payable";
import { dasDueDateForPaymentMonth } from "@/lib/utils/competence-month";
import { generateMonthlyAccountsPayable } from "@/lib/db/queries/accounts-payable-generate";

vi.mock("@/lib/db/queries/active-operation-ids-for-finance", () => ({
  loadActiveOperationIdsForFinance: vi
    .fn()
    .mockResolvedValue(new Set(["op-1"])),
}));

describe("saldo inicial negativo", () => {
  it("aceita initial_cash_balance negativo na API/MCP", () => {
    const parsed = financialSettingsSchema.safeParse({
      initial_cash_balance: -1500.5,
      initial_cash_date: "2026-01-01",
    });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.initial_cash_balance).toBe(-1500.5);
  });
});

describe("categoria accounts_payable", () => {
  it("rejeita categoria inválida / fora do enum", () => {
    const parsed = createAccountPayableSchema.safeParse({
      description: "Teste",
      category: "a_classificar",
      kind: "other",
      competence_month: "2026-03",
      due_date: "2026-03-20",
      amount: 100,
    });
    expect(parsed.success).toBe(false);
  });

  it("aceita categorias canônicas", () => {
    for (const cat of accountPayableCategory.options) {
      const parsed = createAccountPayableSchema.safeParse({
        description: "Ok",
        category: cat,
        kind: "other",
        competence_month: "2026-03-01",
        due_date: "2026-03-20",
        amount: 50,
      });
      expect(parsed.success).toBe(true);
    }
  });
});

describe("DAS no fluxo de caixa D+20", () => {
  const financials = [{ operation_id: "op-1", tax_rate_pct: 6 }];

  it("estimativa cai no dia 20 do mês seguinte à competência", () => {
    const rows = estimatedDasCashOutflows(
      [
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
      financials,
      new Set(),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.competenceYm).toBe("2026-02");
    expect(rows[0]?.dueDate).toBe(dasDueDateForPaymentMonth("2026-03"));
    expect(rows[0]?.amount).toBe(600);
  });

  it("não duplica quando há guia DAS real", () => {
    const covered = taxDasCompetencesWithRealGuide([
      {
        kind: "tax_das",
        status: "prevista",
        competenceMonth: "2026-02-01",
      },
    ]);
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
      accountsPayable: [
        {
          kind: "tax_das",
          status: "prevista",
          competenceMonth: "2026-02-01",
          dueDate: "2026-03-20",
          amount: 580,
          paidAt: null,
          paidAmount: null,
          description: "DAS fev/26",
        },
      ],
      operationFinancials: financials,
      asOf: "2026-03-31",
    });
    expect(estimatedDasCashOutflows([], financials, covered)).toHaveLength(0);
    expect(summary.projectedOut).toBe(580);
  });
});

describe("DAS na geração mensal", () => {
  it("inclui imposto de operação inativa no mês atual com cobrança na competência anterior", async () => {
    const insert = vi.fn().mockReturnValue({
      select: () => ({
        single: () => Promise.resolve({ data: { id: "das-new" }, error: null }),
      }),
    });
    let apReads = 0;
    const client = {
      from: (table: string) => {
        if (table === "operation_costs") {
          return {
            select: () => ({
              is: () => Promise.resolve({ data: [], error: null }),
            }),
          };
        }
        if (table === "operation_financials") {
          return {
            select: () =>
              Promise.resolve({
                data: [
                  {
                    operation_id: "op-encerrada",
                    monthly_recurring_revenue: 0,
                    tax_rate_pct: 6,
                  },
                ],
                error: null,
              }),
          };
        }
        if (table === "client_charges") {
          return {
            select: () => ({
              neq: () =>
                Promise.resolve({
                  data: [
                    {
                      operation_id: "op-encerrada",
                      status: "paga",
                      competence: "2026-12-01",
                      amount: 10_000,
                      discount_amount: 0,
                    },
                  ],
                  error: null,
                }),
            }),
          };
        }
        if (table === "accounts_payable") {
          const listResult = { data: [], error: null };
          const chain = {
            eq: () => chain,
            neq: () => {
              apReads += 1;
              const payload =
                apReads === 1
                  ? listResult
                  : { data: null, error: null };
              return {
                maybeSingle: () => Promise.resolve(payload),
                then: (
                  onFulfilled: (v: typeof payload) => unknown,
                  onRejected?: (e: unknown) => unknown,
                ) => Promise.resolve(payload).then(onFulfilled, onRejected),
              };
            },
          };
          return { select: () => chain, insert };
        }
        if (table === "delivery_system_settings") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () =>
                  Promise.resolve({ data: { value: {} }, error: null }),
              }),
            }),
          };
        }
        throw new Error(`unexpected table ${table}`);
      },
    };

    const result = await generateMonthlyAccountsPayable(
      "2027-01-01",
      { includeDas: true },
      client as never,
    );

    expect(result.createdIds).toContain("das-new");
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "tax_das",
        competence_month: "2026-12-01",
        due_date: "2027-01-20",
        amount: 600,
      }),
    );
    const dasRow = insert.mock.calls[0]?.[0] as { amount: number };
    expect(dasRow.amount).toBe(600);
  });
});

describe("geração mensal idempotente", () => {
  it("não reinsere custo nem DAS existentes", async () => {
    const insert = vi.fn().mockResolvedValue({ data: { id: "new" }, error: null });
    const client = {
      from: (table: string) => {
        if (table === "operation_costs") {
          return {
            select: () => ({
              is: () =>
                Promise.resolve({
                  data: [
                    {
                      id: "cost-1",
                      operation_id: "op-1",
                      label: "Figma",
                      amount: 200,
                      commission_percent: null,
                      category: "infra",
                      recurrence: "mensal",
                      started_at: "2026-01-01",
                      ended_at: null,
                    },
                  ],
                  error: null,
                }),
            }),
          };
        }
        if (table === "operation_financials") {
          return {
            select: () =>
              Promise.resolve({
                data: [
                  {
                    operation_id: "op-1",
                    monthly_recurring_revenue: 5000,
                    tax_rate_pct: 6,
                  },
                ],
                error: null,
              }),
          };
        }
        if (table === "client_charges") {
          return {
            select: () => ({
              neq: () =>
                Promise.resolve({
                  data: [
                    {
                      operation_id: "op-1",
                      status: "prevista",
                      competence: "2026-01-01",
                      amount: 5000,
                      discount_amount: 0,
                    },
                  ],
                  error: null,
                }),
            }),
          };
        }
        if (table === "accounts_payable") {
          let apReads = 0;
          const listResult = {
            data: [
              {
                id: "ap-1",
                operation_cost_id: "cost-1",
                kind: "operation_cost",
                competence_month: "2026-03-01",
                status: "prevista",
              },
            ],
            error: null,
          };
          const chain: {
            eq: () => typeof chain;
            neq: () => {
              maybeSingle: () => Promise<unknown>;
              then: (
                onFulfilled: (v: unknown) => unknown,
                onRejected?: (e: unknown) => unknown,
              ) => Promise<unknown>;
            };
          } = {
            eq: () => chain,
            neq: () => {
              apReads += 1;
              const payload =
                apReads === 1
                  ? listResult
                  : { data: { id: "das-1" }, error: null };
              const builder = {
                maybeSingle: () => Promise.resolve(payload),
                then: (
                  onFulfilled: (v: typeof payload) => unknown,
                  onRejected?: (e: unknown) => unknown,
                ) => Promise.resolve(payload).then(onFulfilled, onRejected),
              };
              return builder;
            },
          };
          return {
            select: () => chain,
            insert,
          };
        }
        if (table === "delivery_system_settings") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: () =>
                  Promise.resolve({ data: { value: {} }, error: null }),
              }),
            }),
          };
        }
        throw new Error(`unexpected table ${table}`);
      },
    };

    const result = await generateMonthlyAccountsPayable(
      "2026-03-01",
      { includeDas: true },
      client as never,
    );
    expect(result.createdIds).toHaveLength(0);
    expect(result.skipped.some((s) => s.reason === "already_exists")).toBe(true);
    expect(result.skipped.some((s) => s.reason === "das_exists")).toBe(true);
    expect(insert).not.toHaveBeenCalled();
  });
});

describe("baixa e estorno", () => {
  it("contabiliza saída paga no caixa real", () => {
    const paid = computeRealCashFlowSummary({
      initialCashBalance: 10_000,
      initialCashDate: "2026-01-01",
      charges: [],
      disbursements: [],
      accountsPayable: [
        {
          kind: "other",
          status: "paga",
          competenceMonth: "2026-03-01",
          dueDate: "2026-03-15",
          amount: 400,
          paidAt: "2026-03-14",
          paidAmount: 400,
          description: "Ferramenta",
        },
      ],
      operationFinancials: [],
      asOf: "2026-03-31",
    });
    expect(paid.cashOut).toBe(400);
    expect(paid.balance).toBe(9600);

    const undone = computeRealCashFlowSummary({
      initialCashBalance: 10_000,
      initialCashDate: "2026-01-01",
      charges: [],
      disbursements: [],
      accountsPayable: [
        {
          kind: "other",
          status: "prevista",
          competenceMonth: "2026-03-01",
          dueDate: "2026-03-15",
          amount: 400,
          paidAt: null,
          paidAmount: null,
          description: "Ferramenta",
        },
      ],
      operationFinancials: [],
      asOf: "2026-03-31",
    });
    expect(undone.cashOut).toBe(0);
    expect(undone.projectedOut).toBe(400);
  });
});