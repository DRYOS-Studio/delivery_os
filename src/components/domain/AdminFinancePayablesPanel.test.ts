import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AdminFinancePayablesPanel } from "@/components/domain/AdminFinancePayablesPanel";
import type {
  AdminPayableRow,
  AdminPayablesSummary,
} from "@/lib/db/queries/admin-finance-payables";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined }),
}));

const summary: AdminPayablesSummary = {
  asOfDate: "2026-12-15",
  monthStart: "2026-12-01",
  monthEnd: "2026-12-31",
  toPayConfirmedThisMonth: 0,
  forecastThisMonth: 0,
  paidThisMonth: 0,
  overdueTotal: 0,
  toPayThisMonth: 0,
};

const companyRow: AdminPayableRow = {
  id: "row-co-1",
  sourceId: "cp-1",
  origin: "company",
  payee: "Fornecedor X",
  category: "servicos",
  clientId: null,
  clientName: null,
  operationId: null,
  operationName: null,
  referralPartnerId: null,
  dueDate: "2026-12-20",
  amount: 500,
  paidAt: null,
  uiStatus: "a_pagar",
  isForecast: false,
  disbursementCategory: null,
  paidAmount: null,
  paymentMethod: null,
  clientChargeId: null,
  companyPayable: { recurrenceMonthly: true } as AdminPayableRow["companyPayable"],
};

describe("AdminFinancePayablesPanel company_payables", () => {
  it("não renderiza Lançar conta Dryos nem ações de escrita em linha company", () => {
    const html = renderToStaticMarkup(
      createElement(AdminFinancePayablesPanel, {
        rows: [companyRow],
        summary,
        clientOptions: [],
        partnerOptions: [],
      }),
    );
    expect(html).not.toContain("Lançar conta Dryos");
    expect(html).not.toContain("Gerar próximo mês");
    expect(html).not.toContain(">Anular<");
    expect(html).not.toContain(">Excluir<");
    expect(html).not.toMatch(/Marcar pago[\s\S]*company-payable-readonly/);
    expect(html).toContain("company-payable-readonly");
    expect(html).toContain("Somente leitura");
  });
});