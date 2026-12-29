import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  loadClientVaultPage,
  loadOperationVaultTabPage,
} from "@/lib/vault/load-client-vault-page";

vi.mock("@/lib/vault/client-vault-access", () => ({
  checkClientVaultAccess: vi.fn(),
}));

vi.mock("@/lib/db/queries/client-credentials", () => ({
  listClientCredentials: vi.fn(),
  listClientCredentialAuditLogs: vi.fn(),
}));

import { checkClientVaultAccess } from "@/lib/vault/client-vault-access";
import {
  listClientCredentialAuditLogs,
  listClientCredentials,
} from "@/lib/db/queries/client-credentials";

const clientId = "11111111-1111-1111-1111-111111111111";
const supabase = {} as never;

describe("loadOperationVaultTabPage", () => {
  beforeEach(() => {
    vi.mocked(checkClientVaultAccess).mockReset();
    vi.mocked(listClientCredentials).mockReset();
    vi.mocked(listClientCredentialAuditLogs).mockReset();
  });

  it("bloqueia rpc_error sem carregar listas", async () => {
    vi.mocked(checkClientVaultAccess).mockResolvedValueOnce({
      kind: "rpc_error",
      message: "cache PostgREST",
    });

    const result = await loadOperationVaultTabPage(supabase, clientId);
    expect(result).toEqual({
      kind: "blocked",
      access: { kind: "rpc_error", message: "cache PostgREST" },
    });
    expect(listClientCredentials).not.toHaveBeenCalled();
  });

  it("carrega credenciais quando allowed", async () => {
    vi.mocked(checkClientVaultAccess).mockResolvedValueOnce({ kind: "allowed" });
    vi.mocked(listClientCredentials).mockResolvedValueOnce([]);
    vi.mocked(listClientCredentialAuditLogs).mockResolvedValueOnce([]);

    const result = await loadOperationVaultTabPage(supabase, clientId);
    expect(result).toMatchObject({
      kind: "ok",
      credentials: [],
      auditLogs: [],
      accessWarning: null,
    });
  });
});

describe("loadClientVaultPage (rota cliente)", () => {
  it("rpc_error na checagem ainda permite ok com aviso", async () => {
    vi.mocked(checkClientVaultAccess).mockResolvedValueOnce({
      kind: "rpc_error",
      message: "aviso legado",
    });
    vi.mocked(listClientCredentials).mockResolvedValueOnce([]);
    vi.mocked(listClientCredentialAuditLogs).mockResolvedValueOnce([]);

    const result = await loadClientVaultPage(supabase, clientId);
    expect(result).toMatchObject({
      kind: "ok",
      accessWarning: "aviso legado",
    });
  });
});