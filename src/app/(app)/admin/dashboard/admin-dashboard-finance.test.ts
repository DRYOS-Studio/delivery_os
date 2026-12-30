import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DashboardFinanceSection } from "@/components/domain/DashboardFinanceSection";
import { DashboardMRRSection } from "@/components/domain/DashboardMRRSection";

const pagePath = join(
  import.meta.dirname,
  "page.tsx",
);

describe("admin dashboard page — fonte financeira única", () => {
  it("carrega real cash e DRE como o /admin/financeiro", () => {
    const src = readFileSync(pagePath, "utf8");
    expect(src).toContain("loadRealCashFlowSummary");
    expect(src).toContain("loadDreCompetenceSummary");
    expect(src).toContain("calendarDateLocalToday");
    expect(src).not.toContain("getGlobalClientCashSummary");
    expect(src).not.toContain("DashboardCashSection");
    expect(src).toContain("requireAdmin");
  });
});

describe("DashboardFinanceSection", () => {
  it("renderiza 4 KPIs alinhados sem custos/margem teóricos", () => {
    const html = renderToStaticMarkup(
      DashboardFinanceSection({
        competenceYm: "2026-12",
        realCash: {
          asOf: "2026-12-28",
          balance: 50_000,
          cashIn: 0,
          cashOut: 0,
          projectedOut: 0,
          projected30dBalance: -100,
          projected30dIn: 0,
          projected30dOut: 0,
          competenceMonthProjection: null,
          upcomingEvents: [],
        },
        dre: {
          competenceYm: "2026-12",
          revenue: 100_000,
          costs: 80_000,
          netProfit: 20_000,
          monthlyProfitGoal: 25_000,
          goalGap: 5000,
          goalPercent: 80,
        },
        clientCash: {
          asOfDate: "2026-12-28",
          monthStart: "2026-12-01",
          monthEnd: "2026-12-31",
          toReceiveThisMonth: 12_000,
          receivedThisMonth: 8_000,
          overdueTotal: 3_000,
        },
        overdueItems: [],
      }),
    );
    expect(html).toContain("Saldo em caixa hoje");
    expect(html).toContain("Caixa projetado (30d)");
    expect(html).toContain("Lucro líquido (DRE)");
    expect(html).toContain("Em atraso");
    expect(html).not.toContain("Custos mensais");
    expect(html).not.toContain("MRR cadastrado");
    expect(html).not.toContain("Previsão de caixa");
  });
});

describe("DashboardMRRSection", () => {
  it("mostra só carteira MRR sem métricas de margem teórica", async () => {
    const html = renderToStaticMarkup(
      await DashboardMRRSection({
        mrrTotal: 42_000,
        activeOperations: 3,
        topClients: [{ clientId: "c1", name: "Acme", mrr: 42_000 }],
      }),
    );
    expect(html).toContain("Carteira recorrente (MRR)");
    expect(html).toContain("MRR contratado:");
    expect(html).not.toContain("Custos mensais");
    expect(html).not.toContain("Margem");
  });
});