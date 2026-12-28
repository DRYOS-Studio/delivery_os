import type { Database } from "@/lib/db/types";
import { mcpDeleteCompanyPayable } from "@/lib/mcp/tools/finance-tools";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

const ADMIN_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PAYABLE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function adminSupabase() {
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
          delete: () => {
            throw new Error("company_payables delete should not be called");
          },
          insert: () => {
            throw new Error("company_payables insert should not be called");
          },
          update: () => {
            throw new Error("company_payables update should not be called");
          },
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
  it("bloqueia escrita em company_payables (legado)", async () => {
    const r = await mcpDeleteCompanyPayable(
      { supabase: adminSupabase(), callerUserId: ADMIN_ID },
      { payable_id: PAYABLE_ID, confirm: true },
    );
    expect(r).toEqual({
      ok: false,
      message:
        "company_payables e legado e nao aceita exclusao. Use delete_account_payable na copia em accounts_payable.",
    });
  });
});