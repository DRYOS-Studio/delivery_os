import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => undefined }),
}));

import { AdminFinanceOverviewPanel } from "@/components/domain/AdminFinanceOverviewPanel";
import type { AdminReceivablesSummary } from "@/lib/db/queries/admin-finance-receivables";

const receivablesSummary: AdminReceivablesSummary = {
  asOfDate: "2026-12-15",
  monthStart: "2026-12-01",
  monthEnd: "2026-12-31",
  toReceiveThisMonth: 1000,
  receivedThisMonth: 2000,
  overdueTotal: 300,
};

describe("AdminFinanceOverviewPanel", () => {
  it("renderiza seletor de competência e blocos na ordem da spec", async () => {
    const html = renderToStaticMarkup(
      await AdminFinanceOverviewPanel({
        competenceYm: "2026-12",
        dre: {
          competenceYm: "2026-12",
          revenue: 50000,
          costs: 30000,
          netProfit: 20000,
          monthlyProfitGoal: 25000,
          goalGap: 5000,
          goalPercent: 80,
        },
        cashFlow: {
          asOf: "2026-12-15",
          balance: 40000,
          cashIn: 1,
          cashOut: 1,
          projectedOut: 1,
          projected30dBalance: 38000,
          projected30dIn: 1000,
          projected30dOut: 3000,
          competenceMonthProjection: {
            competenceYm: "2026-12",
            windowStart: "2026-12-01",
            windowEnd: "2026-12-31",
            startBalance: 39000,
            totalIn: 1000,
            totalOut: 3000,
            endBalance: 38000,
          },
          upcomingEvents: [
            {
              date: "2026-12-20",
              amount: 500,
              direction: "out",
              label: "DAS",
              kind: "das",
            },
          ],
        },
        receivablesSummary,
        settings: {
          id: "s",
          initialCashBalance: 10000,
          initialCashDate: "2026-01-01",
          monthlyProfitGoal: 25000,
          notes: null,
          updatedAt: "",
        },
        alerts: [],
      }),
    );
    const competenceIdx = html.indexOf('data-testid="finance-competence-picker"');
    const cashIdx = html.indexOf('data-testid="real-cash-flow-panel"');
    const dreIdx = html.indexOf('data-testid="finance-clarity-panel"');
    expect(competenceIdx).toBeGreaterThan(-1);
    expect(competenceIdx).toBeLessThan(cashIdx);
    expect(cashIdx).toBeLessThan(dreIdx);
    expect(html).toMatch(/Margem[\s\S]*40,0%/);
  });

  it("margem mostra travessão com receita zero", async () => {
    const html = renderToStaticMarkup(
      await AdminFinanceOverviewPanel({
        competenceYm: "2026-12",
        dre: {
          competenceYm: "2026-12",
          revenue: 0,
          costs: 0,
          netProfit: 0,
          monthlyProfitGoal: 25000,
          goalGap: 25000,
          goalPercent: 0,
        },
        cashFlow: {
          asOf: "2026-12-15",
          balance: 0,
          cashIn: 0,
          cashOut: 0,
          projectedOut: 0,
          projected30dBalance: 0,
          projected30dIn: 0,
          projected30dOut: 0,
          competenceMonthProjection: null,
          upcomingEvents: [],
        },
        receivablesSummary,
        settings: {
          id: "s",
          initialCashBalance: null,
          initialCashDate: null,
          monthlyProfitGoal: 25000,
          notes: null,
          updatedAt: "",
        },
        alerts: [],
      }),
    );
    expect(html).toMatch(/Margem[\s\S]*—/);
  });
});