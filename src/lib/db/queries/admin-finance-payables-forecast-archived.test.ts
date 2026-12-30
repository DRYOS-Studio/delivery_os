import { describe, expect, it } from "vitest";
import { buildFinancePayableForecasts } from "@/lib/db/queries/admin-finance-payables-forecast";

const ACTIVE_OP = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ARCHIVED_OP = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const baseInput = {
  asOf: "2026-11-30",
  monthStart: "2026-11-01",
  monthEnd: "2026-11-30",
  refYm: "2026-11",
  clientMap: new Map<string, string>(),
  opMap: new Map([
    [ACTIVE_OP, "Ativa"],
    [ARCHIVED_OP, "Arquivada"],
  ]),
  confirmedRows: [],
  charges: [],
  partners: new Map(),
  companyPayables: [],
  activeOperationIds: new Set([ACTIVE_OP]),
  commissionRules: {
    rulesV2Activated: false,
    referenceTaxPct: 6,
  },
  operationCosts: [
    {
      id: "cost-active",
      operation_id: ACTIVE_OP,
      category: "servicos_terceiros" as const,
      label: "Custo ativo",
      amount: 500,
      commission_percent: null,
      commission_mode: null,
      recurrence: "mensal",
      started_at: "2026-01-01",
      ended_at: null,
      referral_partner_id: null,
    },
    {
      id: "cost-archived",
      operation_id: ARCHIVED_OP,
      category: "servicos_terceiros" as const,
      label: "Custo migrado do campo único",
      amount: 900,
      commission_percent: null,
      commission_mode: null,
      recurrence: "mensal",
      started_at: "2026-01-01",
      ended_at: null,
      referral_partner_id: null,
    },
  ],
  financials: [
    {
      operation_id: ARCHIVED_OP,
      monthly_recurring_revenue: 10000,
      tax_rate_pct: 10,
    },
  ],
};

describe("buildFinancePayableForecasts — operações arquivadas", () => {
  it("não projeta custos mensais nem imposto de operação fora do conjunto ativo", () => {
    const rows = buildFinancePayableForecasts(baseInput);
    expect(rows.some((r) => r.payee === "Custo ativo")).toBe(true);
    expect(
      rows.some((r) => r.payee === "Custo migrado do campo único"),
    ).toBe(false);
    expect(rows.some((r) => r.payee === "Imposto operação")).toBe(false);
  });
});