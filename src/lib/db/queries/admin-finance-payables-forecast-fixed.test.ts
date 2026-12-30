import { describe, expect, it } from "vitest";
import { buildFinancePayableForecasts } from "@/lib/db/queries/admin-finance-payables-forecast";
import { PARTNER_COMMISSION_CTX_V2 } from "@/lib/utils/partner-commission-test-context";

const OP = "e1111111-1111-4111-8111-111111111111";
const CLIENT = "c1111111-1111-4111-8111-111111111111";
const COST_FIX = "f2222222-2222-4222-8222-222222222222";
const PARTNER = "b2222222-2222-4222-8222-222222222222";

describe("buildFinancePayableForecasts — comissão fixa", () => {
  it("prevê uma linha por custo e competência em mensalidade em aberto com vencimento no mês", () => {
    const competence = "2026-11-01";
    const rows = buildFinancePayableForecasts({
      asOf: "2026-12-31",
      monthStart: "2026-12-01",
      monthEnd: "2026-12-31",
      refYm: "2026-12",
      clientMap: new Map([[CLIENT, "Cliente"]]),
      opMap: new Map([[OP, "Op"]]),
      confirmedRows: [],
      charges: [
        {
          id: "a2111111-1111-4111-8111-111111111113",
          client_id: CLIENT,
          operation_id: OP,
          paid_amount: 0,
          paid_at: null,
          status: "prevista",
          amount: 1000,
          discount_amount: 0,
          competence,
          charge_type: "mensalidade",
        },
      ],
      operationCosts: [
        {
          id: COST_FIX,
          operation_id: OP,
          category: "comissoes",
          label: "Fixo",
          amount: 350,
          commission_percent: null,
          commission_mode: "fixed_monthly",
          recurrence: "mensal",
          started_at: "2026-01-01",
          ended_at: null,
          referral_partner_id: PARTNER,
        },
      ],
      commissionRules: PARTNER_COMMISSION_CTX_V2,
      financials: [],
      partners: new Map([[PARTNER, { name: "Parceiro", commission_payment_day: null }]]),
      companyPayables: [],
      activeOperationIds: new Set([OP]),
    });
    const fixed = rows.filter((r) => r.category === "Comissão fixa (prevista)");
    expect(fixed).toHaveLength(1);
    expect(fixed[0]?.amount).toBe(350);
    expect(fixed[0]?.dueDate.startsWith("2026-12")).toBe(true);
  });
});