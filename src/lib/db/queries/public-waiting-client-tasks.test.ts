import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const limit = vi.fn();
  const order = vi.fn(() => ({ limit }));
  const chain: Record<string, unknown> = {};
  const is = vi.fn(() => chain);
  const eq = vi.fn(() => chain);
  chain.is = is;
  chain.eq = eq;
  chain.order = order;
  chain.limit = limit;
  const select = vi.fn(() => chain);
  const from = vi.fn(() => ({ select }));
  return { from, select, limit, is, eq, rows: [] as unknown[] };
});

vi.mock("@/lib/db/client", () => ({
  createAdmin: () => ({ from: mocks.from }),
}));

import { listPublicWaitingClientTasks } from "@/lib/db/queries/public-report";

describe("listPublicWaitingClientTasks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.limit.mockImplementation(async () => ({
      data: mocks.rows,
      error: null,
    }));
  });

  it("inclui vencida e sem prazo; exclui frente arquivada e outra operação", async () => {
    mocks.rows = [
      {
        id: "t-overdue",
        title: "Vencida",
        due_date: "2020-01-01",
        frente: { operation_id: "op-1", archived_at: null },
      },
      {
        id: "t-nodue",
        title: "Sem prazo",
        due_date: null,
        frente: { operation_id: "op-1", archived_at: null },
      },
      {
        id: "t-archived",
        title: "Arquivada",
        due_date: "2026-02-01",
        frente: { operation_id: "op-1", archived_at: "2026-01-01" },
      },
      {
        id: "t-other-op",
        title: "Outra op",
        due_date: "2026-02-01",
        frente: { operation_id: "op-2", archived_at: null },
      },
    ];

    const result = await listPublicWaitingClientTasks("op-1");
    expect(result.map((r) => r.id)).toEqual(["t-overdue", "t-nodue"]);
    expect(mocks.select).toHaveBeenCalled();
    expect(mocks.eq).toHaveBeenCalledWith("status", "waiting_client");
    expect(mocks.is).toHaveBeenCalledWith("area_id", null);
  });
});