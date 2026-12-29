import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");

describe("Home / — gate financeiro admin", () => {
  it("consultas de caixa e DRE ficam no bloco Suspense só para admin", () => {
    const page = readFileSync(
      join(root, "src/app/(app)/page.tsx"),
      "utf8",
    );
    const finance = readFileSync(
      join(root, "src/components/domain/HomeFinanceKpis.tsx"),
      "utf8",
    );

    expect(page).not.toContain("loadRealCashFlowSummary");
    expect(page).not.toContain("loadDreCompetenceSummary");
    expect(page).not.toContain("getDashboardSummary");
    expect(page).toMatch(/isAdmin\s*\?/);
    expect(page).toContain("HomeFinanceKpisSection");
    const sections = readFileSync(
      join(root, "src/components/domain/HomeTodaySections.tsx"),
      "utf8",
    );
    expect(finance).toContain("loadRealCashFlowSummary");
    expect(sections).toContain("HomeFinanceKpisSection");
    expect(sections).toContain("loadRealCashFlowSummary");
  });

  it("loadHomeTodayTasks diferencia aguardando cliente admin vs membro", () => {
    const homeToday = readFileSync(
      join(root, "src/lib/db/queries/home-today.ts"),
      "utf8",
    );
    expect(homeToday).toMatch(/if\s*\(\s*options\.isAdmin\s*\)/);
    expect(homeToday).toContain("listOpenWaitingClientTasksForHome");
    expect(homeToday).toContain("countOpenWaitingClientTasks");
    expect(homeToday).toContain("assigneeForQueue");
  });
});