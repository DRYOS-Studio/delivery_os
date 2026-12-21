import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { MCP_TOOL_ZOD_ARGS } from "@/lib/mcp/tool-args/bindings";
import { MCP_TOOL_DEFINITIONS, mcpToolIsIdempotent } from "@/lib/mcp/tools/registry";
import { dispatchMcpTool } from "@/lib/mcp/tools/dispatch";
import { supabaseTaskStatusCatalogChain } from "@/test/supabase-task-status-catalog";

const id = "11111111-1111-4111-8111-111111111111";
const design = { task_kind: "design", design_briefing: "Briefing", design_copy: "Texto aprovado", design_format: "Post", design_dimensions: "1080x1080", design_quantity: 2, design_reviewer_id: id };
function fake(options: { existing?: Record<string, unknown>; error?: string; zero?: boolean } = {}) {
  const inserts: Record<string, unknown>[] = [], updates: Record<string, unknown>[] = [];
  const rpcCalls: unknown[] = [];
  const existing = { id, title: "Peça", status: "todo", area_id: null, frente_id: id, operation_id: id, parent_task_id: null, ...design, ...options.existing };
  const result = (data: unknown) => ({ data, error: options.error ? { message: options.error, code: "23514" } : null });
  const supabase = {
    rpc: async (name: string, args: unknown) => {
      rpcCalls.push({ name, args });
      return result(id);
    },
    from: (table: string) => {
      if (table === "task_status_catalog") return supabaseTaskStatusCatalogChain();
      return {
        select: () => ({ eq: () => ({ maybeSingle: async () => result(existing) }) }),
        insert: (row: Record<string, unknown>) => {
          inserts.push(row);
          return { select: () => ({ single: async () => result({ id, operation_id: id }) }) };
        },
        update: (row: Record<string, unknown>) => {
          updates.push(row);
          return {
            eq: () => ({
              select: () => ({
                maybeSingle: async () => result(options.zero ? null : { id }),
              }),
            }),
          };
        },
      };
    },
  } as unknown as SupabaseClient<Database>;
  return { ctx: { supabase, callerUserId: id }, inserts, updates, rpcCalls };
}
async function call(name: string, args: Record<string, unknown>, f = fake()) {
  const binding = MCP_TOOL_ZOD_ARGS[name];
  expect(binding).toBeDefined();
  const parsed = binding!.safeParse(args);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  return dispatchMcpTool({ toolName: name, args: parsed.data as Record<string, unknown>, ctx: f.ctx });
}
describe("MCP Design published contract and dispatch", () => {
  it("normalizes only input alias geral and keeps general creation", async () => {
    const f = fake();
    expect(await call("create_task", { frente_id: id, title: "Geral", status: "todo", task_kind: "geral" }, f)).toMatchObject({ ok: true });
    expect(f.inserts[0]).toMatchObject({ task_kind: "general", design_copy: null });
  });
  it.each(["create_task", "create_area_task"])("%s advertises and persists Design", async name => {
    const f = fake();
    const properties = MCP_TOOL_DEFINITIONS.find(t => t.name === name)?.inputSchema.properties;
    for (const key of Object.keys(design)) expect(properties).toHaveProperty(key);
    expect(await call(name, { frente_id: id, operation_id: id, area_id: name === "create_area_task" ? id : undefined, title: "Design", status: "todo", ...design }, f)).toMatchObject({ ok: true });
    expect(f.inserts[0]).toMatchObject(design);
  });
  it.each(["done", "review"])("refuses General %s conversion with inherited status through binding and dispatch", async status => {
    const f = fake({ existing: { task_kind: "general", status } });
    expect(await call("update_task", { task_id: id, ...design }, f)).toMatchObject({ ok: false, error: expect.stringContaining("status inicial") });
    expect(f.updates).toHaveLength(0);
  });
  it.each(["todo", "doing"])("allows General conversion with explicit initial %s without approval", async status => {
    const f = fake({ existing: { task_kind: "general", status: "done" } });
    expect(await call("update_task", { task_id: id, ...design, status }, f)).toMatchObject({ ok: true });
    expect(f.updates).toEqual([{ ...design, status }]);
  });
  it.each(["done", "review"])("preserves General %s outside conversion", async status => {
    const f = fake({ existing: { task_kind: "general", status } });
    expect(await call("update_task", { task_id: id, title: "Geral editada" }, f)).toMatchObject({ ok: true });
    expect(f.updates).toEqual([{ title: "Geral editada" }]);
  });
  it("allows Design without versions to become General", async () => {
    const f = fake();
    expect(await call("update_task", { task_id: id, task_kind: "general" }, f)).toMatchObject({ ok: true });
    expect(f.updates[0]).toMatchObject({ task_kind: "general", design_reviewer_id: null });
  });
  it("edits a partial design without clearing omitted fields", async () => {
    const f = fake();
    expect(await call("update_task", { task_id: id, design_copy: "Copy nova" }, f)).toMatchObject({ ok: true });
    expect(f.updates).toEqual([{ design_copy: "Copy nova" }]);
  });
  it("refuses null required design and design fields on general", async () => {
    const f = fake();
    expect(await call("update_task", { task_id: id, design_copy: null }, f)).toMatchObject({ ok: false });
    expect(f.updates).toHaveLength(0);
    expect(await call("create_task", { frente_id: id, title: "Geral", status: "todo", design_copy: "não descartar" }, f)).toMatchObject({ ok: false });
  });
  it("rejects explicitly supplied design null on general instead of silently dropping it", async () => {
    expect(await call("create_task", { frente_id: id, title: "Geral", status: "todo", design_copy: null })).toMatchObject({ ok: false });
  });
  it("forwards authoritative invalidReviewer error clearly", async () => {
    const f = fake({ error: "Revisor inválido: escolha um perfil interno com acesso real à tarefa." });
    expect(await call("create_area_task", { operation_id: id, area_id: id, title: "Design", status: "todo", ...design }, f)).toMatchObject({ ok: false, error: expect.stringContaining("Revisor inválido") });
  });
  it("does not report update success on zero rows", async () => {
    expect(await call("update_task", { task_id: id, title: "Outro título" }, fake({ zero: true }))).toMatchObject({ ok: false });
  });
  it("registers link/description with authoritative RPC and generic idempotency", async () => {
    const f = fake();
    expect(await call("register_design_delivery_version", { task_id: id, delivery_url: "https://example.invalid/final", delivery_description: "Versão final", idempotency_key: "delivery-retry-001" }, f)).toMatchObject({ ok: true, version_id: id });
    expect(f.rpcCalls).toEqual([{ name: "register_design_delivery_version", args: { p_task_id: id, p_delivery_url: "https://example.invalid/final", p_delivery_description: "Versão final", p_note: null } }]);
    expect(mcpToolIsIdempotent("register_design_delivery_version")).toBe(true);
    expect(MCP_TOOL_DEFINITIONS.find(t => t.name === "register_design_delivery_version")?.access).toBe("write");
    expect(MCP_TOOL_DEFINITIONS.some(t => /^(approve|decide|request_changes).*design/.test(t.name))).toBe(false);
  });
  it("submits Design review through workflow RPC, never raw status update", async () => {
    const f = fake();
    expect(await call("change_task_status", { task_id: id, status: "review" }, f)).toMatchObject({ ok: true });
    expect(f.updates).toHaveLength(0);
    expect(f.rpcCalls).toEqual([{ name: "submit_design_review", args: { p_task_id: id } }]);
  });
  it.each(["change_task_status", "update_task"])("%s never approves a Design via raw done", async name => {
    const f = fake();
    const result = await call(name, { task_id: id, status: "done" }, f);
    expect(result).toMatchObject({ ok: false });
    expect(f.updates).toHaveLength(0);
  });
  it.each([{}, { delivery_url: "javascript:alert(1)" }, { delivery_url: "https://example.invalid/a b" }, { delivery_description: "   " }, { delivery_description: "a", actor_profile_id: id }])("rejects invalid or forged delivery payload %j", async payload => {
    const f = fake();
    expect(await call("register_design_delivery_version", { task_id: id, ...payload }, f)).toMatchObject({ ok: false });
    expect(f.rpcCalls).toHaveLength(0);
  });
});
