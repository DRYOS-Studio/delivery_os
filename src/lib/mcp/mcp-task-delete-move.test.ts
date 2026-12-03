import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { MCP_TOOL_DEFINITIONS } from "@/lib/mcp/tools/registry";
import { mcpDeleteTaskSchema, mcpUpdateTaskSchema } from "@/lib/mcp/tool-args/task-update";
import { mcpDeleteTask, mcpUpdateTask } from "@/lib/mcp/tools/task-tools";

const TASK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const FRENTE_A = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const FRENTE_B = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const OPERATION_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const ADMIN_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

describe("MCP task delete/move catalog", () => {
  it("publica delete_task e update_task com additionalProperties false", () => {
    const del = MCP_TOOL_DEFINITIONS.find((t) => t.name === "delete_task");
    const upd = MCP_TOOL_DEFINITIONS.find((t) => t.name === "update_task");
    expect(del?.access).toBe("admin");
    expect(del?.inputSchema).toMatchObject({
      additionalProperties: false,
      required: ["task_id", "confirm"],
    });
    expect(upd?.inputSchema).toMatchObject({ additionalProperties: false });
    const props = (upd?.inputSchema as { properties?: Record<string, unknown> }).properties;
    expect(props?.frente_id).toBeDefined();
  });
});

describe("mcpUpdateTaskSchema strict", () => {
  it("rejeita frente_id fantasma não listado no schema publicado", () => {
    const unknown = mcpUpdateTaskSchema.safeParse({
      task_id: TASK_ID,
      frente_id: FRENTE_B,
      typo_field: true,
    });
    expect(unknown.success).toBe(false);
  });

  it("aceita frente_id válido", () => {
    const ok = mcpUpdateTaskSchema.safeParse({ task_id: TASK_ID, frente_id: FRENTE_B });
    expect(ok.success).toBe(true);
  });
});

describe("mcpDeleteTaskSchema", () => {
  it("exige confirm: true", () => {
    expect(mcpDeleteTaskSchema.safeParse({ task_id: TASK_ID }).success).toBe(false);
    expect(mcpDeleteTaskSchema.safeParse({ task_id: TASK_ID, confirm: true }).success).toBe(true);
  });
});

describe("mcpUpdateTask frente_id", () => {
  it("move tarefa de entrega e propagates subtarefas na mesma operação", async () => {
    const updates: { table: string; patch: Record<string, unknown>; filter: Record<string, unknown> }[] =
      [];
    const supabase = {
      from(table: string) {
        return {
          select: () => ({
            eq: (col: string, val: string) => ({
              maybeSingle: async () => {
                if (table === "tasks" && col === "id" && val === TASK_ID) {
                  return {
                    data: {
                      id: TASK_ID,
                      area_id: null,
                      frente_id: FRENTE_A,
                      operation_id: OPERATION_ID,
                      parent_task_id: null,
                    },
                    error: null,
                  };
                }
                if (table === "frentes" && col === "id" && val === FRENTE_B) {
                  return {
                    data: { id: FRENTE_B, operation_id: OPERATION_ID },
                    error: null,
                  };
                }
                return { data: null, error: null };
              },
            }),
          }),
          update: (patch: Record<string, unknown>) => ({
            eq: (col: string, val: string) => {
              updates.push({ table, patch, filter: { [col]: val } });
              return { error: null, select: () => ({ maybeSingle: async () => ({ data: { id: TASK_ID }, error: null }) }) };
            },
          }),
        };
      },
    } as unknown as SupabaseClient<Database>;

    const result = await mcpUpdateTask(supabase, { task_id: TASK_ID, frente_id: FRENTE_B });
    expect(result).toEqual({ ok: true, id: TASK_ID });
    expect(updates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          table: "tasks",
          patch: { frente_id: FRENTE_B, operation_id: OPERATION_ID },
          filter: { id: TASK_ID },
        }),
        expect.objectContaining({
          table: "tasks",
          patch: { frente_id: FRENTE_B, operation_id: OPERATION_ID },
          filter: { parent_task_id: TASK_ID },
        }),
      ]),
    );
  });

  it("rejeita campo desconhecido com mensagem clara", async () => {
    const supabase = {} as SupabaseClient<Database>;
    const result = await mcpUpdateTask(supabase, { task_id: TASK_ID, unknown_x: 1 });
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining("desconhecido") });
  });

  it("rejeita frente em outra operação", async () => {
    const supabase = {
      from(table: string) {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => {
                if (table === "tasks") {
                  return {
                    data: {
                      id: TASK_ID,
                      area_id: null,
                      frente_id: FRENTE_A,
                      operation_id: OPERATION_ID,
                      parent_task_id: null,
                    },
                    error: null,
                  };
                }
                if (table === "frentes") {
                  return {
                    data: {
                      id: FRENTE_B,
                      operation_id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
                    },
                    error: null,
                  };
                }
                return { data: null, error: null };
              },
            }),
          }),
          update: () => ({ eq: () => Promise.resolve({ error: null }) }),
        };
      },
    } as unknown as SupabaseClient<Database>;

    const result = await mcpUpdateTask(supabase, { task_id: TASK_ID, frente_id: FRENTE_B });
    expect(result).toMatchObject({
      ok: false,
      message: expect.stringContaining("mesma operação"),
    });
  });
});

describe("mcpDeleteTask", () => {
  function adminSupabase(opts: { exists: boolean; deleteError?: string }) {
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
        if (table === "tasks") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () =>
                  opts.exists
                    ? { data: { id: TASK_ID }, error: null }
                    : { data: null, error: null },
              }),
            }),
            delete: () => ({
              eq: async () => ({
                error: opts.deleteError ? { message: opts.deleteError, code: "XX" } : null,
              }),
            }),
          };
        }
        return {
          select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
        };
      },
    } as unknown as SupabaseClient<Database>;
  }

  it("nega não-admin", async () => {
    const supabase = {
      from(table: string) {
        if (table === "profiles") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { role: "member" }, error: null }),
              }),
            }),
          };
        }
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) };
      },
    } as unknown as SupabaseClient<Database>;
    const r = await mcpDeleteTask(
      { supabase, callerUserId: ADMIN_ID },
      { task_id: TASK_ID, confirm: true },
    );
    expect(r).toMatchObject({ ok: false, forbidden: true });
  });

  it("hard delete quando tarefa existe", async () => {
    const r = await mcpDeleteTask(
      { supabase: adminSupabase({ exists: true }), callerUserId: ADMIN_ID },
      { task_id: TASK_ID, confirm: true },
    );
    expect(r).toEqual({ ok: true, data: { id: TASK_ID } });
  });

  it("not_found quando tarefa ausente", async () => {
    const r = await mcpDeleteTask(
      { supabase: adminSupabase({ exists: false }), callerUserId: ADMIN_ID },
      { task_id: TASK_ID, confirm: true },
    );
    expect(r).toMatchObject({ ok: false, notFound: true, message: expect.stringContaining("não encontrada") });
  });
});