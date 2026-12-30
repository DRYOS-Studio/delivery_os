import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Contagem estática de ondas (await encadeado / Promise.all) — baseline pós-refactor.
 * Não substitui medição em runtime (proxy, rede).
 */
const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");

function countPromiseAllBlocks(source: string): number {
  return (source.match(/Promise\.all\(/g) ?? []).length;
}

describe("perf — ondas estáticas (pós)", () => {
  it("Home page dispara financeiro e corpo em Suspense paralelos (admin)", () => {
    const page = readFileSync(join(root, "src/app/(app)/page.tsx"), "utf8");
    expect(page).toContain("HomeFinanceKpisSection");
    expect(page).toContain("HomeTodayBody");
    expect(page).not.toContain("loadHomeTodayTasks");
  });

  it("Home loadHomeTodayTasks paraleliza my tasks e waiting client admin", () => {
    const src = readFileSync(
      join(root, "src/lib/db/queries/home-today.ts"),
      "utf8",
    );
    expect(src).toContain("Promise.all");
    expect(src).toContain("buildHomeTasksListPresentation");
    expect(src).not.toContain("buildTasksListPresentation");
    expect(src).toMatch(
      /loadHomeTodayTasks = cache\(\s*\n?\s*\(isAdmin: boolean, personId: string \| null\)/,
    );
  });

  it("loaders financeiros repassam client explícito para settings", () => {
    const cash = readFileSync(
      join(root, "src/lib/db/queries/real-cash-flow-summary.ts"),
      "utf8",
    );
    const dre = readFileSync(
      join(root, "src/lib/db/queries/dre-competence-summary.ts"),
      "utf8",
    );
    expect(cash).toContain("financialSettingsForLoader(client)");
    expect(dre).toContain("financialSettingsForLoader(client)");
  });

  it("Financeiro visão: accounts_payable uma vez no lote", () => {
    const src = readFileSync(
      join(root, "src/app/(app)/admin/financeiro/page.tsx"),
      "utf8",
    );
    expect(src).toContain("accountsPayablePromise");
    expect(src).toContain("loadRealCashFlowSummary(");
    expect(src).toContain("nav.competenceYm");
  });

  it("clients/[id] layout: getClient e getProfile em paralelo", () => {
    const src = readFileSync(
      join(root, "src/app/(app)/clients/[id]/layout.tsx"),
      "utf8",
    );
    expect(src).toContain("Promise.all([getClient(id), getProfile()])");
  });
});