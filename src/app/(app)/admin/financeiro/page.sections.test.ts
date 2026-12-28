import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("admin/financeiro page sections", () => {
  const pagePath = join(
    process.cwd(),
    "src/app/(app)/admin/financeiro/page.tsx",
  );
  const source = readFileSync(pagePath, "utf8");

  it("Visão geral não carrega listas completas de receber/pagar projetado", () => {
    const visaoBlock = source.match(
      /if \(nav\.section === "visao"\) \{([\s\S]*?)\n  \}\n\n  if \(nav\.section === "configuracoes"\)/,
    )?.[1];
    expect(visaoBlock).toBeDefined();
    expect(visaoBlock).not.toContain("listAdminReceivables()");
    expect(visaoBlock).not.toContain("listAdminPayables()");
    expect(visaoBlock).toContain("loadAdminReceivablesSummary");
  });

  it("carrega recebíveis completos só em Receber", () => {
    expect(source).toContain('nav.section === "receber"');
    expect(source).toMatch(
      /section === "receber"[\s\S]*listAdminReceivables\(\)/,
    );
  });

  it("Configurações e Visão geral em returns separados", () => {
    expect(source).toContain("AdminFinanceOverviewPanel");
    expect(source).toContain('nav.section === "configuracoes"');
    const configBlock = source.match(
      /if \(nav\.section === "configuracoes"\) \{([\s\S]*?)\n  \}\n\n  if \(nav\.section === "receber"\)/,
    )?.[1];
    expect(configBlock).toContain("AdminFinancialSettingsPanel");
    expect(configBlock).not.toContain("AdminFinanceReceivablesPanel");
    expect(configBlock).not.toContain("AdminFinanceOverviewPanel");
  });

  it("não existe loading.tsx dedicado na rota financeiro", () => {
    const loadingPath = join(
      process.cwd(),
      "src/app/(app)/admin/financeiro/loading.tsx",
    );
    let exists = true;
    try {
      readFileSync(loadingPath);
    } catch {
      exists = false;
    }
    expect(exists).toBe(false);
  });
});