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
  it("Home loadHomeTodayTasks paraleliza my tasks e waiting client admin", () => {
    const src = readFileSync(
      join(root, "src/lib/db/queries/home-today.ts"),
      "utf8",
    );
    expect(src).toContain("Promise.all");
    expect(src).toContain("buildHomeTasksListPresentation");
    expect(src).not.toContain("buildTasksListPresentation");
  });

  it("Financeiro visão: getFinancialSettings no mesmo lote", () => {
    const src = readFileSync(
      join(root, "src/app/(app)/admin/financeiro/page.tsx"),
      "utf8",
    );
    expect(src).toMatch(
      /nav\.section === "visao"[\s\S]*Promise\.all\([\s\S]*getFinancialSettings/,
    );
  });

  it("clients/[id] layout: getClient e getProfile em paralelo", () => {
    const src = readFileSync(
      join(root, "src/app/(app)/clients/[id]/layout.tsx"),
      "utf8",
    );
    expect(src).toContain("Promise.all([getClient(id), getProfile()])");
  });
});