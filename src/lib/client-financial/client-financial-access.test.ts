import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { showCacInFinancialDetails } from "@/components/domain/ClientFinancialOverview";
import { computeLtvCacRatio } from "@/lib/utils/client-charge-ltv";
import { isOperationCostInMonthlyBreakdown } from "@/lib/db/queries/operation-costs";
import {
  formatRecurringMarginProjectedListHint,
  recurringMarginMetricVariant,
  recurringMarginPillVariant,
} from "@/lib/client-financial/recurring-margin-display";

const repoRoot = join(__dirname, "../../..");

describe("membro sem acesso ao bloco financeiro", () => {
  it("lista ativa carrega resumo enriquecido só para admin (ClientsActiveList)", () => {
    const src = readFileSync(
      join(repoRoot, "src/components/domain/ClientsActiveList.tsx"),
      "utf8",
    );
    expect(src).toContain("loadEnrichedClientFinancialSummaries");
    expect(src).toMatch(/isAdmin && clients\.length/);
  });

  it("visão do cliente só renderiza overview para admin", () => {
    const src = readFileSync(
      join(repoRoot, "src/app/(app)/clients/[id]/page.tsx"),
      "utf8",
    );
    expect(src).toMatch(/\{isAdmin && financial/);
    expect(src).toMatch(/getEnrichedClientFinancialSummary/);
  });
});

describe("CAC zero", () => {
  it("ltv/cac null com CAC zero", () => {
    expect(computeLtvCacRatio(5000, 0)).toBeNull();
  });

  it("bloco CAC oculto em Mais detalhes quando CAC é zero", () => {
    expect(showCacInFinancialDetails(0)).toBe(false);
    expect(showCacInFinancialDetails(1)).toBe(true);
  });
});

describe("data única vigente vs futuro (America/Sao_Paulo)", () => {
  it("custo com início após a referência não conta como vigente", () => {
    const ref = "2026-01-01";
    expect(
      isOperationCostInMonthlyBreakdown(
        { voided_at: null, started_at: "2026-01-02", ended_at: null },
        ref,
      ),
    ).toBe(false);
    expect(
      isOperationCostInMonthlyBreakdown(
        { voided_at: null, started_at: "2026-01-01", ended_at: null },
        ref,
      ),
    ).toBe(true);
  });
});

describe("cores margem atual vs projetada", () => {
  const marginHealthyProjectedLow = {
    kind: "ok" as const,
    value: 600,
    pct: 60,
    belowAlert: false,
    hasDirectCost: true,
    breakdown: {
      mrr: 1000,
      taxOnMrr: 0,
      commission: 0,
      directCosts: 400,
      allocations: 0,
    },
    projected: {
      value: 400,
      pct: 40,
      belowAlert: true,
      effectiveFrom: "2026-02-01",
      breakdown: {
        mrr: 1000,
        taxOnMrr: 0,
        commission: 0,
        directCosts: 600,
        allocations: 0,
      },
    },
  };

  it("cor da margem atual ignora projeção baixa", () => {
    expect(recurringMarginMetricVariant(marginHealthyProjectedLow)).toBe("sage");
    expect(recurringMarginPillVariant(marginHealthyProjectedLow)).toBe("sage");
  });

  it("indicador de lista para projeção abaixo de 55%", () => {
    expect(
      formatRecurringMarginProjectedListHint(marginHealthyProjectedLow),
    ).toBe("→ 40,0% em 01/02/2026");
  });

  it("sem indicador quando projeção não está em alerta", () => {
    const m = {
      ...marginHealthyProjectedLow,
      projected: { ...marginHealthyProjectedLow.projected, pct: 70, belowAlert: false },
    };
    expect(formatRecurringMarginProjectedListHint(m)).toBeNull();
  });
});