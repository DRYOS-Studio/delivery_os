import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const maybeSingle = vi.fn();
  const eq = vi.fn(() => ({ maybeSingle }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  return { maybeSingle, eq, select, from };
});

vi.mock("@/lib/db/client", () => ({
  createAdmin: () => ({ from: mocks.from }),
  createServer: vi.fn(),
}));

import {
  getPublicLinkByToken,
  isLinkExpired,
} from "@/lib/db/queries/publicLinks";

describe("getPublicLinkByToken", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("retorna null quando token não existe", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(getPublicLinkByToken("missing")).resolves.toBeNull();
  });

  it("retorna null quando revogado ou expirado", async () => {
    mocks.maybeSingle.mockResolvedValue({
      data: {
        id: "l1",
        operation_id: "op",
        revoked_at: "2026-01-01",
        expires_at: null,
        operation: { archived_at: null, status: "em_operacao", client: { archived_at: null } },
      },
      error: null,
    });
    await expect(
      getPublicLinkByToken("00000000-0000-4000-8000-000000000001"),
    ).resolves.toBeNull();

    const future = new Date(Date.now() + 86_400_000).toISOString();
    mocks.maybeSingle.mockResolvedValue({
      data: {
        id: "l1",
        operation_id: "op",
        revoked_at: null,
        expires_at: "2000-01-01T00:00:00Z",
        operation: { archived_at: null, status: "em_operacao", client: { archived_at: null } },
      },
      error: null,
    });
    expect(isLinkExpired("2000-01-01T00:00:00Z")).toBe(true);
    await expect(
      getPublicLinkByToken("00000000-0000-4000-8000-000000000002"),
    ).resolves.toBeNull();
    void future;
  });

  it("retorna null para operação arquivada, cancelada ou cliente arquivado", async () => {
    mocks.maybeSingle.mockResolvedValue({
      data: {
        id: "l1",
        operation_id: "op",
        revoked_at: null,
        expires_at: null,
        operation: {
          archived_at: "2026-01-02",
          status: "em_operacao",
          client: { archived_at: null },
        },
      },
      error: null,
    });
    await expect(
      getPublicLinkByToken("00000000-0000-4000-8000-000000000003"),
    ).resolves.toBeNull();

    mocks.maybeSingle.mockResolvedValue({
      data: {
        id: "l1",
        operation_id: "op",
        revoked_at: null,
        expires_at: null,
        operation: {
          archived_at: null,
          status: "cancelada",
          client: { archived_at: null },
        },
      },
      error: null,
    });
    await expect(
      getPublicLinkByToken("00000000-0000-4000-8000-000000000004"),
    ).resolves.toBeNull();

    mocks.maybeSingle.mockResolvedValue({
      data: {
        id: "l1",
        operation_id: "op",
        revoked_at: null,
        expires_at: null,
        operation: {
          archived_at: null,
          status: "em_operacao",
          client: { archived_at: "2026-01-03" },
        },
      },
      error: null,
    });
    await expect(
      getPublicLinkByToken("00000000-0000-4000-8000-000000000005"),
    ).resolves.toBeNull();
  });

  it("resolve link válido", async () => {
    mocks.maybeSingle.mockResolvedValue({
      data: {
        id: "link-1",
        operation_id: "op-9",
        revoked_at: null,
        expires_at: null,
        operation: {
          archived_at: null,
          status: "em_operacao",
          client: { archived_at: null },
        },
      },
      error: null,
    });
    await expect(
      getPublicLinkByToken("00000000-0000-4000-8000-000000000010"),
    ).resolves.toEqual({ id: "link-1", operationId: "op-9" });
  });
});