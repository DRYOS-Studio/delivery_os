import { describe, expect, it, beforeEach, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";

const { listAdminPayables, listAdminReceivables } = vi.hoisted(() => ({
  listAdminPayables: vi.fn(async () => ({
    rows: [
      {
        sourceId: "disb-1",
        origin: "disbursement" as const,
        payee: "Parceiro A",
        category: "Comissão parceiro",
        clientId: "c1",
        operationId: "op1",
        dueDate: "2026-12-01",
        amount: 100,
        uiStatus: "a_pagar" as const,
        paidAt: null,
        paymentMethod: null,
      },
    ],
    summary: {
      asOfDate: "2026-11-30",
      monthStart: "2026-11-01",
      monthEnd: "2026-11-30",
      toPayConfirmedThisMonth: 100,
      forecastThisMonth: 0,
      toPayThisMonth: 100,
      paidThisMonth: 0,
      overdueTotal: 0,
    },
  })),
  listAdminReceivables: vi.fn(async () => ({
    rows: [],
    summary: {
      asOfDate: "2026-11-30",
      monthStart: "2026-11-01",
      monthEnd: "2026-11-30",
      toReceiveThisMonth: 0,
      receivedThisMonth: 0,
      overdueTotal: 0,
    },
  })),
}));

vi.mock("@/lib/db/queries/admin-finance-payables", () => ({
  listAdminPayables,
}));

vi.mock("@/lib/db/queries/admin-finance-receivables", () => ({
  listAdminReceivables,
}));

vi.mock("@/lib/mcp/tools/shared", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@/lib/mcp/tools/shared")>();
  return {
    ...mod,
    mcpRequireAdmin: vi.fn(async () => null),
  };
});

import { mcpListPayables, mcpListReceivables } from "@/lib/mcp/tools/finance-tools";

describe("mcpListPayables / mcpListReceivables", () => {
  const fakeDb = { from: vi.fn() } as unknown as SupabaseClient<Database>;

  beforeEach(() => {
    listAdminPayables.mockClear();
    listAdminReceivables.mockClear();
  });

  it("list_payables repassa ctx.supabase para listAdminPayables", async () => {
    const r = await mcpListPayables(
      { supabase: fakeDb, callerUserId: "u1" },
      {},
    );
    expect(r.ok).toBe(true);
    expect(listAdminPayables).toHaveBeenCalledWith(fakeDb);
    if (r.ok && "data" in r) {
      expect(r.data.payables).toHaveLength(1);
      expect(r.data.payables[0]).toMatchObject({ amount: 100 });
    }
  });

  it("list_receivables repassa ctx.supabase para listAdminReceivables", async () => {
    await mcpListReceivables({ supabase: fakeDb, callerUserId: "u1" }, {});
    expect(listAdminReceivables).toHaveBeenCalledWith(fakeDb);
  });
});