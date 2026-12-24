import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTaskAction, createAreaTaskAction, updateTaskAction } from "@/lib/actions/tasks";
import { mcpCreateDeliveryTask, mcpCreateAreaTask, mcpUpdateTask } from "@/lib/mcp/tools/task-tools";
import { dispatchMcpTool } from "@/lib/mcp/tools/dispatch";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { supabaseTaskStatusCatalogChain } from "@/test/supabase-task-status-catalog";

const f = vi.hoisted(() => {
  const task = "dd000000-0000-4000-8000-000000000001";
  const operation = "0b000000-0000-4000-8000-000000000001";
  const rpc = vi.fn();
  const directAssignees = vi.fn();
  const row = { id: task, operation_id: operation, area_id: null, frente_id: "ff000000-0000-4000-8000-000000000001", parent_task_id: null };
  const result = { data: row, error: null };
  const chain = () => ({
    select: () => chain(), insert: () => chain(), update: () => chain(),
    eq: () => chain(), single: async () => result, maybeSingle: async () => result,
    then: (resolve: (v: typeof result) => unknown) => Promise.resolve(result).then(resolve),
  });
  const db = { rpc, from: (table: string) => {
    if (table === "task_status_catalog") return supabaseTaskStatusCatalogChain();
    if (table === "task_assignees") {
      directAssignees();
      return {
        select: () => ({
          eq: async () => ({ data: [], error: null }),
        }),
      };
    }
    if (table === "frentes") {
      return {
        select: () => ({
          eq: () => ({
            single: async () => ({ data: { operation_id: operation }, error: null }),
            maybeSingle: async () => ({ data: { operation_id: operation }, error: null }),
          }),
        }),
      };
    }
    return { ...chain(), delete: () => chain() };
  }};
  return { task, operation, rpc, directAssignees, db };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/server", () => ({
  requireUserAction: async () => ({ ok: true, data: { id: "user" } }),
  requireAdminAction: async () => ({ ok: true, data: { id: "user" } }),
}));
vi.mock("@/lib/db/client", () => ({
  createServer: async () => f.db,
  createAdmin: () => f.db,
}));
vi.mock("@/lib/db/queries/tasks", () => ({ getTask: async () => ({ id: f.task, operationId: f.operation, frenteId: "ff000000-0000-4000-8000-000000000001" }) }));
vi.mock("@/lib/notifications/task-whatsapp", () => ({
  notifyTaskAssignedWhatsAppFireAndForget: vi.fn(),
}));
const person = "ee000000-0000-4000-8000-000000000001";
const area = "ab000000-0000-4000-8000-000000000001";
const frente = "ff000000-0000-4000-8000-000000000001";
const db = f.db as unknown as SupabaseClient<Database>;
function form(): FormData {
  const data = new FormData();
  data.set("title", "Responsável externo");
  data.set("status", "todo");
  data.set("area_id", area);
  data.set("assignee_person_ids", person);
  return data;
}
beforeEach(() => { vi.clearAllMocks(); f.rpc.mockResolvedValue({ error: null }); });
const calls = [
  ["app create_task", () => createTaskAction(frente, form())],
  ["app create_area_task", () => createAreaTaskAction(f.operation, form())],
  ["app update_task", () => updateTaskAction(f.task, form())],
  ["MCP create_task", () => mcpCreateDeliveryTask(db, { frente_id: frente, title: "Externo", status: "todo", assignee_person_ids: [person] })],
  ["MCP create_area_task", () => mcpCreateAreaTask(db, { operation_id: f.operation, area_id: area, title: "Externo", status: "todo", assignee_person_ids: [person] })],
  ["MCP update_task", () => mcpUpdateTask(db, { task_id: f.task, assignee_person_ids: [person] })],
] as const;
describe("responsáveis app/MCP", () => {
  for (const [name, call] of calls) {
    const isUpdate = name.includes("update");
    it(`${name} usa substituição atômica sem delete separado`, async () => {
      expect((await call()).ok).toBe(true);
      expect(f.rpc).toHaveBeenCalledWith("replace_task_assignees", { p_task_id: f.task, p_person_ids: [person] });
      if (!isUpdate) {
        expect(f.directAssignees).not.toHaveBeenCalled();
      }
    });
    it(`${name} preserva motivo de recusa cross-client`, async () => {
      const message = "Responsável inválido: selecione uma pessoa interna visível ou externa do mesmo cliente da operação.";
      f.rpc.mockResolvedValue({ error: { message, code: "23514" } });
      const result = await call();
      expect(result.ok).toBe(false);
      expect(JSON.stringify(result)).toContain(message);
      if (!isUpdate) {
        expect(f.directAssignees).not.toHaveBeenCalled();
      }
    });
  }
});
describe("MCP dispatch preserva erro para JSON-RPC", () => {
  for (const toolName of ["create_task", "create_area_task", "update_task"]) {
    it(toolName, async () => {
      f.rpc.mockResolvedValue({ error: { message: "Externo deve ser do mesmo cliente da operação." } });
      const args = toolName === "update_task"
        ? { task_id: f.task, assignee_person_ids: [person] }
        : { ...(toolName === "create_task" ? { frente_id: frente } : { operation_id: f.operation, area_id: area }),
            title: "Externo", status: "todo", assignee_person_ids: [person] };
      const result = await dispatchMcpTool({ toolName, args, ctx: { supabase: db, callerUserId: "user" } });
      expect(result).toMatchObject({ ok: false, error: expect.stringContaining("mesmo cliente") });
    });
  }
});
