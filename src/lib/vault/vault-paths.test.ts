import { describe, expect, it } from "vitest";
import {
  clientVaultPaths,
  operationVaultPaths,
} from "@/lib/vault/vault-paths";

describe("vault paths", () => {
  const clientId = "11111111-1111-1111-1111-111111111111";
  const operationId = "22222222-2222-2222-2222-222222222222";

  it("links do cliente preservam rotas legadas", () => {
    const paths = clientVaultPaths(clientId);
    expect(paths.listHref).toBe(`/clients/${clientId}/cofre`);
    expect(paths.newHref).toBe(`/clients/${clientId}/cofre/new`);
    expect(paths.editHref("cred")).toBe(
      `/clients/${clientId}/cofre/cred/edit`,
    );
  });

  it("links da operação mantêm contexto da aba", () => {
    const paths = operationVaultPaths(operationId);
    expect(paths.listHref).toBe(`/operations/${operationId}?tab=cofre`);
    expect(paths.newHref).toBe(`/operations/${operationId}/cofre/new`);
    expect(paths.editHref("cred")).toBe(
      `/operations/${operationId}/cofre/cred/edit`,
    );
  });
});