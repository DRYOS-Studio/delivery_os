import type { Database } from "@/lib/db/types";
import { mcpDeleteCompanyPayable } from "@/lib/mcp/tools/finance-tools";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

const ADMIN_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PAYABLE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

type PayableFixture = {
  exists: boolean;
  paidAt?: string | null;
  voidedAt?: string | null;
  deleteError?: string;
};

function adminSupabase(fixture: PayableFixture) {
  const row = fixture.exists
    ? {
        id: PAYABLE_ID,
        description: "Test",
        category: "outros" as const,
        amount: 100,
        due_date: "2026-01-01",
        paid_at: fixture.paidAt ?? null,
        paid_amount: null,
        payment_method: null,
        notes: null,
        client_id: null,
        operation_id: null,
        recurrence_monthly: false,
        voided_at: fixture.voidedAt ?? null,
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      }
    : null;

  return {
    from(table: string) {
      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { role: "admin" }, error: null }),
            }),
          }),
        };
      }
      if (table === "company_payables") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: row, error: null }),
            }),
          }),
          delete: () => ({
            eq: async () => ({
              error: fixture.deleteError
                ? { message: fixture.deleteError, code: "XX" }
                : null,
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
        }),
      };
    },
  } as unknown as SupabaseClient<Database>;
}

describe("mcpDeleteCompanyPayable", () => {
  it("exige confirm: true", async () => {
    const r = await mcpDeleteCompanyPayable(
      { supabase: adminSupabase({ exists: true }), callerUserId: ADMIN_ID },
      { payable_id: PAYABLE_ID },
    );
    expect(r).toMatchObject({ ok: false });
  });

  it("hard delete quando não pago", async () => {
    const r = await mcpDeleteCompanyPayable(
      { supabase: adminSupabase({ exists: true }), callerUserId: ADMIN_ID },
      { payable_id: PAYABLE_ID, confirm: true },
    );
    expect(r).toEqual({ ok: true, data: { id: PAYABLE_ID } });
  });

  it("recusa conta paga", async () => {
    const r = await mcpDeleteCompanyPayable(
      {
        supabase: adminSupabase({
          exists: true,
          paidAt: "2026-01-02",
        }),
        callerUserId: ADMIN_ID,
      },
      { payable_id: PAYABLE_ID, confirm: true },
    );
    expect(r).toMatchObject({
      ok: false,
      message: expect.stringContaining("paga"),
    });
  });

  it("not_found quando ausente", async () => {
    const r = await mcpDeleteCompanyPayable(
      { supabase: adminSupabase({ exists: false }), callerUserId: ADMIN_ID },
      { payable_id: PAYABLE_ID, confirm: true },
    );
    expect(r).toMatchObject({
      ok: false,
      notFound: true,
      message: expect.stringContaining("não encontrada"),
    });
  });
});