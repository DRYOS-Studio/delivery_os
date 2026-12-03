import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { dispatchMcpTool } from "@/lib/mcp/tools/dispatch";
const id = "11111111-1111-4111-8111-111111111111";
const row = { id, frente_id: id, operation_id: id, area_id: null, title: "Peça", description: null,
  status: "doing", parent_task_id: null, start_date: null, due_date: null, tags: null, quick_win_id: null,
  sla_incident_id: null, created_at: "2026-12-03T12:00:00Z", updated_at: "2026-12-03T12:00:00Z", completed_at: null,
  task_kind: "design", design_briefing: "Briefing", design_copy: "Copy", design_format: "Post", design_dimensions: "1x1",
  design_quantity: 1, design_reviewer_id: id, design_approved_version_id: null, design_approved_by: null, design_approved_at: null };
const version = { id: "v1", version_no: 1, file_id: null, delivery_url: "https://example.invalid/art", delivery_description: "Arte", note: null, created_by: id, created_at: "2026-12-03T12:00:00Z" };
function fake(kind = "design", error: string | null = null, missing = false, options: {
  initial?: Record<string, unknown>; snapshot?: unknown; currentVersion?: typeof version; review?: unknown;
} = {}) {
  const calls: unknown[] = [];
  const initial = { ...row, task_kind: kind, ...options.initial };
  const q = { order: () => q, range: () => q, eq: () => q, in: () => q,
    maybeSingle: async () => ({ data: missing ? null : initial, error: null }),
    then: (resolve: (v: unknown) => unknown) => Promise.resolve(resolve({ data: missing ? [] : [initial], error: null })) };
  const supabase = { from: () => ({ select: () => q }), rpc: async (name: string, args: unknown) => {
    calls.push({ name, args }); return { data: [{ task_id: id,
      task_snapshot: options.snapshot === undefined ? row : options.snapshot,
      current_delivery_version: options.currentVersion ?? version,
      review: options.review ?? { state: "changes_requested", version_id: "v1" } }], error: error ? { message: error } : null };
  } } as unknown as SupabaseClient<Database>;
  return { ctx: { supabase, callerUserId: id }, calls };
}
describe("MCP design read summaries", () => {
  it("get/list return the same version and review in one scoped batch", async () => {
    const f = fake();
    const expected = { ...row, current_delivery_version: version, review: { state: "changes_requested", version_id: "v1" } };
    expect(await dispatchMcpTool({ toolName: "get_task", args: { task_id: id }, ctx: f.ctx })).toEqual({ ok: true, task: expected });
    expect(await dispatchMcpTool({ toolName: "list_tasks", args: {}, ctx: f.ctx })).toEqual({ ok: true, tasks: [expected] });
    expect(f.calls).toEqual(Array(2).fill({ name: "get_design_delivery_summaries", args: { p_task_ids: [id] } }));
  });
  it.each(["get_task", "list_tasks"])("%s uses the RPC task snapshot when a new version invalidates approval between reads", async toolName => {
    const operation = { id, name: "Operação", status: "active" }, assignees = [{ person_id: id }];
    const snapshot = { ...row, title: "Peça atualizada", design_copy: "Copy nova", design_quantity: 3, updated_at: "2026-12-03T13:00:00Z" };
    const v2 = { ...version, id: "v2", version_no: 2 };
    const review = { state: "pending", version_id: "v2", approved_version_id: null, approved_by: null, approved_at: null };
    const f = fake("design", null, false, { initial: { status: "done", design_approved_version_id: "v1", design_approved_by: id,
      design_approved_at: row.created_at, completed_at: row.created_at, operation, assignees }, snapshot: { ...snapshot, secret_future_column: "must not leak" }, currentVersion: v2, review });
    const expected = { ...snapshot, operation, assignees, current_delivery_version: v2, review };
    expect(await dispatchMcpTool({ toolName, args: toolName === "get_task" ? { task_id: id } : {}, ctx: f.ctx }))
      .toEqual(toolName === "get_task" ? { ok: true, task: expected } : { ok: true, tasks: [expected] });
  });
  it.each([null, {}, { ...row, status: "invented" }, { ...row, id: "22222222-2222-4222-8222-222222222222" }, { ...row, operation_id: "22222222-2222-4222-8222-222222222222" }, { ...row, frente_id: null }, { ...row, area_id: id }])("fails closed for missing, invalid or moved task snapshot %j", async snapshot => {
    const f = fake("design", null, false, { snapshot });
    for (const toolName of ["get_task", "list_tasks"]) {
      expect(await dispatchMcpTool({ toolName, args: toolName === "get_task" ? { task_id: id } : {}, ctx: f.ctx }))
        .toMatchObject({ ok: false, error: expect.stringContaining("consulte a tarefa novamente") });
    }
  });
  it("does not fabricate empty review on summary failure", async () => {
    const f = fake("design", "Falha ao ler revisão");
    expect(await dispatchMcpTool({ toolName: "get_task", args: { task_id: id }, ctx: f.ctx })).toMatchObject({ ok: false, error: "Falha ao ler revisão" });
  });
  it("general has null summary and does not query design data", async () => {
    const f = fake("general");
    expect(await dispatchMcpTool({ toolName: "get_task", args: { task_id: id }, ctx: f.ctx })).toMatchObject({ ok: true, task: { task_kind: "general", current_delivery_version: null, review: null } });
    expect(f.calls).toHaveLength(0);
  });
  it("inaccessible task reveals nothing and empty list stays empty", async () => {
    const f = fake("design", null, true);
    expect(await dispatchMcpTool({ toolName: "get_task", args: { task_id: id }, ctx: f.ctx })).toMatchObject({ ok: false });
    expect(await dispatchMcpTool({ toolName: "list_tasks", args: {}, ctx: f.ctx })).toEqual({ ok: true, tasks: [] });
    expect(f.calls).toHaveLength(0);
  });
});
