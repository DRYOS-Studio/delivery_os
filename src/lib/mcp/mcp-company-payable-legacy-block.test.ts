import type { Database } from "@/lib/db/types";
import {
  mcpCreateCompanyPayable,
  mcpDeleteCompanyPayable,
  mcpMarkCompanyPayablePaid,
  mcpUpdateCompanyPayable,
} from "@/lib/mcp/tools/finance-tools";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

const ADMIN_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MEMBER_ID = "22222222-2222-4222-8222-222222222222";
const PAYABLE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function profileRoleSupabase(role: "admin" | "member"): SupabaseClient<Database> {
  return {
    from(table: string) {
      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { role }, error: null }),
            }),
          }),
        };
      }
      if (table === "company_payables") {
        return {
          insert: () => {
            throw new Error("company_payables insert should not be called");
          },
          update: () => {
            throw new Error("company_payables update should not be called");
          },
          delete: () => {
            throw new Error("company_payables delete should not be called");
          },
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: null, error: null }),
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

const legacyCases = [
  {
    name: "create_company_payable",
    run: (ctx: { supabase: SupabaseClient<Database>; callerUserId: string }) =>
      mcpCreateCompanyPayable(ctx, {
        description: "X",
        category: "outros",
        amount: 10,
        due_date: "2026-12-01",
      }),
    message:
      "company_payables e legado e nao aceita novos lancamentos. Use create_account_payable.",
  },
  {
    name: "update_company_payable",
    run: (ctx: { supabase: SupabaseClient<Database>; callerUserId: string }) =>
      mcpUpdateCompanyPayable(ctx, { payable_id: PAYABLE_ID, amount: 20 }),
    message:
      "company_payables e legado e nao aceita edicao. Localize a copia em accounts_payable com list_accounts_payable e use update_account_payable.",
  },
  {
    name: "mark_company_payable_paid",
    run: (ctx: { supabase: SupabaseClient<Database>; callerUserId: string }) =>
      mcpMarkCompanyPayablePaid(ctx, {
        payable_id: PAYABLE_ID,
        paid_at: "2026-12-01",
        paid_amount: 10,
      }),
    message:
      "company_payables e legado. De baixa na copia em accounts_payable com mark_account_payable_paid.",
  },
  {
    name: "delete_company_payable",
    run: (ctx: { supabase: SupabaseClient<Database>; callerUserId: string }) =>
      mcpDeleteCompanyPayable(ctx, { payable_id: PAYABLE_ID, confirm: true }),
    message:
      "company_payables e legado e nao aceita exclusao. Use delete_account_payable na copia em accounts_payable.",
  },
] as const;

describe("company_payables MCP write tools (legado bloqueado)", () => {
  it.each(legacyCases)(
    "$name recusa nao-admin antes da mensagem de legado",
    async ({ run }) => {
      const r = await run({
        supabase: profileRoleSupabase("member"),
        callerUserId: MEMBER_ID,
      });
      expect(r).toMatchObject({
        ok: false,
        forbidden: true,
        message: "Ação restrita a administradores.",
      });
      expect(r.ok === false && r.message).not.toContain("legado");
    },
  );

  it.each(legacyCases)(
    "$name admin recebe bloqueio legado sem tocar no banco",
    async ({ run, message }) => {
      const r = await run({
        supabase: profileRoleSupabase("admin"),
        callerUserId: ADMIN_ID,
      });
      expect(r).toEqual({ ok: false, message });
    },
  );
});