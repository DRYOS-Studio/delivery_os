import { describe, expect, it, vi, beforeEach } from "vitest";
import { loadOperationVaultForm } from "@/lib/vault/load-operation-vault-form";

vi.mock("@/lib/db/queries/operations", () => ({
  getOperation: vi.fn(),
}));

vi.mock("@/lib/db/client", () => ({
  createServer: vi.fn(),
}));

vi.mock("@/lib/vault/client-vault-access", () => ({
  checkClientVaultAccess: vi.fn(),
}));

import { createServer } from "@/lib/db/client";
import { getOperation } from "@/lib/db/queries/operations";
import { checkClientVaultAccess } from "@/lib/vault/client-vault-access";

const operationId = "22222222-2222-2222-2222-222222222222";
const clientId = "11111111-1111-1111-1111-111111111111";

const op = {
  id: operationId,
  name: "Operação Core",
  client: { id: clientId, name: "Cliente", slug: "cliente" },
};

describe("loadOperationVaultForm", () => {
  beforeEach(() => {
    vi.mocked(getOperation).mockReset();
    vi.mocked(createServer).mockReset();
    vi.mocked(checkClientVaultAccess).mockReset();
  });

  it("retorna not_found sem operação", async () => {
    vi.mocked(getOperation).mockResolvedValueOnce(null);
    await expect(loadOperationVaultForm(operationId)).resolves.toEqual({
      kind: "not_found",
    });
  });

  it("bloqueia forbidden", async () => {
    vi.mocked(getOperation).mockResolvedValueOnce(op as never);
    vi.mocked(createServer).mockResolvedValueOnce({} as never);
    vi.mocked(checkClientVaultAccess).mockResolvedValueOnce({
      kind: "forbidden",
    });

    await expect(loadOperationVaultForm(operationId)).resolves.toEqual({
      kind: "blocked",
      clientId,
      access: { kind: "forbidden" },
    });
  });

  it("bloqueia rpc_error (fail-closed)", async () => {
    vi.mocked(getOperation).mockResolvedValueOnce(op as never);
    vi.mocked(createServer).mockResolvedValueOnce({} as never);
    vi.mocked(checkClientVaultAccess).mockResolvedValueOnce({
      kind: "rpc_error",
      message: "RPC falhou",
    });

    await expect(loadOperationVaultForm(operationId)).resolves.toEqual({
      kind: "blocked",
      clientId,
      access: { kind: "rpc_error", message: "RPC falhou" },
    });
  });

  it("carrega operações do cliente quando allowed", async () => {
    vi.mocked(getOperation).mockResolvedValueOnce(op as never);
    const order = vi.fn().mockReturnValue({
      data: [{ id: operationId, name: "Operação Core" }],
      error: null,
    });
    const select = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        is: vi.fn().mockReturnValue({ order }),
      }),
    });
    const from = vi.fn().mockReturnValue({ select });
    vi.mocked(createServer).mockResolvedValueOnce({ from } as never);
    vi.mocked(checkClientVaultAccess).mockResolvedValueOnce({ kind: "allowed" });

    const result = await loadOperationVaultForm(operationId);
    expect(result).toEqual({
      kind: "ok",
      operationId,
      clientId,
      clientName: "Cliente",
      operationName: "Operação Core",
      operations: [{ id: operationId, name: "Operação Core" }],
    });
  });
});