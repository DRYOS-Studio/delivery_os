import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("clients/[id] visão (page.tsx)", () => {
  const pagePath = join(
    process.cwd(),
    "src/app/(app)/clients/[id]/page.tsx",
  );
  const source = readFileSync(pagePath, "utf8");

  it("admin: carrega resumo financeiro e lista de operações visíveis", () => {
    expect(source).toContain("getActiveOperations({ clientId: id, scope: \"visivel\" })");
    expect(source).toContain("getClientFinancialSummary");
    expect(source).toContain("ClientOperationsListSection");
    expect(source).not.toContain("getClientSummary");
    expect(source).not.toContain("ClientSummarySection");
  });

  it("membro: getActiveOperations roda fora do guard de admin", () => {
    const opsFetch = source.indexOf("getActiveOperations({ clientId: id, scope: \"visivel\" })");
    const adminFinancial = source.indexOf("if (isAdmin)");
    expect(opsFetch).toBeGreaterThan(-1);
    expect(adminFinancial).toBeGreaterThan(-1);
    expect(opsFetch).toBeLessThan(adminFinancial);
  });

  it("cliente sem operação: seção recebe loadFailed e operations", () => {
    expect(source).toContain("operationsLoadFailed");
    expect(source).toMatch(/ClientOperationsListSection[\s\S]*loadFailed/);
  });
});

describe("clients/[id] layout cabeçalho", () => {
  const layoutPath = join(
    process.cwd(),
    "src/app/(app)/clients/[id]/layout.tsx",
  );
  const source = readFileSync(layoutPath, "utf8");

  it("não exibe subtítulo com slug nem data de criação", () => {
    expect(source).not.toContain("subtitle=");
    expect(source).not.toContain("formatDateBR");
    expect(source).not.toContain("criado em");
  });
});