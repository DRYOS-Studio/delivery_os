import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { mcpChangeTaskStatus, mcpCreateDeliveryTask } from "@/lib/mcp/tools/task-tools";
import { supabaseTaskStatusCatalogChain } from "@/test/supabase-task-status-catalog";

function fake(): { client: SupabaseClient<Database>; inserts: unknown[]; updates: unknown[] } {
  const inserts: unknown[] = []; const updates: unknown[] = [];
  const client = {
    rpc: async () => ({ error: null }),
    from: (table: string) => {
      if (table === "task_status_catalog") return supabaseTaskStatusCatalogChain();
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data:
                table === "frentes"
                  ? { operation_id: "0b000000-0000-4000-8000-000000000001" }
                  : table === "tasks"
                    ? { id: "t", task_kind: "general" }
                    : null,
              error: null,
            }),
          }),
        }),
        insert: (v: unknown) => {
          inserts.push(v);
          return { select: () => ({ single: async () => ({ data: { id: "t", operation_id: "op" }, error: null }) }) };
        },
        update: (v: unknown) => {
          updates.push(v);
          return {
            eq: () => ({
              select: () => ({ maybeSingle: async () => ({ data: { id: "t" }, error: null }) }),
            }),
          };
        },
      };
    },
  } as unknown as SupabaseClient<Database>;
  return { client, inserts, updates };
}
const frente = "ff000000-0000-4000-8000-000000000001";

describe("MCP — compatibilidade Geral/Design/review", () => {
  it("create_task antigo continua geral", async () => {
    const f = fake();
    expect(await mcpCreateDeliveryTask(f.client, { frente_id: frente, title: "Antiga", status: "todo" })).toMatchObject({ ok: true });
    expect(f.inserts[0]).toMatchObject({ task_kind: "general", design_reviewer_id: null });
  });
  it("create_task design exige contrato e grava campos tipados", async () => {
    const f = fake();
    expect(await mcpCreateDeliveryTask(f.client, { frente_id: frente, title: "Peça", status: "todo", task_kind: "design" })).toMatchObject({ ok: false });
    const ok = await mcpCreateDeliveryTask(f.client, { frente_id: frente, title: "Peça", status: "todo", task_kind: "design", design_briefing: "B", design_copy: "C", design_format: "Post", design_dimensions: "1080", design_quantity: 1, design_reviewer_id: "22222222-2222-4222-8222-222222222222" });
    expect(ok).toMatchObject({ ok: true });
    expect(f.inserts[0]).toMatchObject({ task_kind: "design", design_quantity: 1 });
  });
  it("change_task_status aceita review", async () => {
    const f = fake();
    expect(await mcpChangeTaskStatus(f.client, { task_id: "dd000000-0000-4000-8000-000000000001", status: "review" })).toMatchObject({ ok: true });
    expect(f.updates[0]).toEqual({ status: "review" });
  });
});
