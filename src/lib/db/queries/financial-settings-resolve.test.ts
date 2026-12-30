import { describe, expect, it, beforeEach, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";

const { withClient, cookieCached, mockRow } = vi.hoisted(() => {
  const row = {
    id: "00000000-0000-0000-0000-000000000001",
    initialCashBalance: 1000,
    initialCashDate: "2026-01-01",
    monthlyProfitGoal: 30_000,
    notes: null,
    updatedAt: "2026-01-01T00:00:00Z",
  };
  return {
    mockRow: row,
    withClient: vi.fn(async () => row),
    cookieCached: vi.fn(async () => ({ ...row, monthlyProfitGoal: 25_000 })),
  };
});

vi.mock("@/lib/db/queries/financial-settings", () => ({
  getFinancialSettings: cookieCached,
  getFinancialSettingsWithClient: withClient,
  FINANCIAL_SETTINGS_SINGLETON_ID: "00000000-0000-0000-0000-000000000001",
}));

import { financialSettingsForLoader } from "@/lib/db/queries/financial-settings-for-loader";
import { loadRealCashFlowSummary } from "@/lib/db/queries/real-cash-flow-summary";

function emptySupabase(): SupabaseClient<Database> {
  const result = { data: [] as unknown[], error: null as null };
  const chain: Record<string, unknown> = {};
  const link = (): typeof chain => chain;
  for (const method of [
    "select",
    "neq",
    "eq",
    "is",
    "in",
    "order",
    "limit",
    "or",
    "lte",
  ]) {
    chain[method] = link;
  }
  chain.maybeSingle = () =>
    Promise.resolve({ data: null, error: null } as const);
  chain.then = (
    onFulfilled: (value: typeof result) => unknown,
    onRejected?: (reason: unknown) => unknown,
  ) => Promise.resolve(result).then(onFulfilled, onRejected);
  return {
    from: () => chain,
  } as unknown as SupabaseClient<Database>;
}

describe("financialSettingsForLoader", () => {
  beforeEach(() => {
    withClient.mockClear();
    cookieCached.mockClear();
  });

  it("com client explícito usa getFinancialSettingsWithClient, não o cache de cookies", async () => {
    const supabase = emptySupabase();
    const row = await financialSettingsForLoader(supabase);
    expect(withClient).toHaveBeenCalledWith(supabase);
    expect(cookieCached).not.toHaveBeenCalled();
    expect(row.monthlyProfitGoal).toBe(30_000);
  });

  it("sem client usa cache por requisição (getFinancialSettings)", async () => {
    const row = await financialSettingsForLoader(undefined);
    expect(cookieCached).toHaveBeenCalledTimes(1);
    expect(withClient).not.toHaveBeenCalled();
    expect(row.monthlyProfitGoal).toBe(25_000);
  });
});

describe("loadRealCashFlowSummary — MCP com supabase explícito", () => {
  beforeEach(() => {
    withClient.mockClear();
    cookieCached.mockClear();
  });

  it("propaga o client para settings (mesmo caminho que financial-clarity-pr3-tools)", async () => {
    const supabase = emptySupabase();
    await loadRealCashFlowSummary("2026-06-01", supabase, []);
    expect(withClient).toHaveBeenCalledWith(supabase);
    expect(cookieCached).not.toHaveBeenCalled();
  });
});