import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";

const state = vi.hoisted(() => ({ supabase: null as unknown, setCached: null as unknown }));

vi.mock("@/lib/notifications/task-whatsapp", () => ({
  notifyTaskAssignedWhatsAppFireAndForget: vi.fn(),
}));

vi.mock("@/lib/mcp/idempotency", () => {
  const setCachedMcpResult = vi.fn(async () => undefined);
  state.setCached = setCachedMcpResult;
  return { getCachedMcpResult: vi.fn(async () => null), setCachedMcpResult };
});
vi.mock("@/lib/mcp/resolve-caller-jwt", () => ({
  resolveMcpCallerJwt: vi.fn(async () => ({
    ok: true,
    jwt: "jwt-falso",
    ctx: { mcpAgent: true, profileId: "p-1", scopes: ["read", "write"], tokenId: "t", tokenName: null },
  })),
}));
vi.mock("@/lib/mcp/supabase-user-client", () => ({
  createUserSupabase: () => state.supabase,
}));

import { supabaseTaskStatusCatalogChain } from "@/test/supabase-task-status-catalog";
import { POST } from "@/app/api/mcp/route";
import {
  ASSIGNEES_DEADLOCK_PUBLIC_MESSAGE,
  mcpCreateAreaTask,
  mcpCreateDeliveryTask,
  mcpUpdateTask,
} from "@/lib/mcp/tools/task-tools";

const TASK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const FRENTE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const OP_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const AREA_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const PERSON_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const FIXED = "Não foi possível atualizar os responsáveis agora. Tente novamente.";

// Marcadores internos: nenhum pode aparecer em resposta pública.
const LEAK = {
  message: "deadlock detected MARCA_MSG_ORIGINAL",
  details: "Process 4242 waits for ShareLock on transaction 9001 MARCA_DETAIL; blocked by process 4343.",
  hint: "See server log MARCA_HINT for query details.",
  context: "SQL statement MARCA_CONTEXT in PL/pgSQL function replace_task_assignees line 12 on table task_assignees",
};
const LEAK_MARKERS = [
  "MARCA_MSG_ORIGINAL", "MARCA_DETAIL", "MARCA_HINT", "MARCA_CONTEXT", "deadlock detected",
  "ShareLock", "task_assignees", "replace_task_assignees", "4242", "9001",
];

function deadlockError() {
  return { code: "40P01", ...LEAK };
}

function makeSupabase(rpcImpl: () => Promise<{ error: unknown }>) {
  const rpc = vi.fn(async (name: string) => {
    if (name === "set_task_webhook_actor_context") {
      return { error: null };
    }
    return rpcImpl();
  });
  const insertTasks = vi.fn(() => ({
    select: () => ({ single: async () => ({ data: { id: TASK_ID, operation_id: OP_ID }, error: null }) }),
  }));
  const supabase = {
    rpc,
    from(table: string) {
      if (table === "task_status_catalog") return supabaseTaskStatusCatalogChain();
      if (table === "frentes") {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { operation_id: OP_ID }, error: null }) }) }) };
      }
      if (table === "tasks") {
        return {
          insert: insertTasks,
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: TASK_ID, area_id: null, frente_id: FRENTE_ID, operation_id: OP_ID, parent_task_id: null, task_kind: "general", title: "t", status: "todo" },
                error: null,
              }),
            }),
          }),
          update: () => ({
            eq: () => ({
              select: () => ({
                maybeSingle: async () => ({ data: { id: TASK_ID }, error: null }),
              }),
            }),
          }),
        };
      }
      if (table === "task_assignees") {
        return {
          select: () => ({
            eq: async () => ({ data: [], error: null }),
          }),
        };
      }
      throw new Error(`tabela inesperada ${table}`);
    },
  };
  return { supabase: supabase as unknown as SupabaseClient<Database>, rpc };
}

const createDeliveryArgs = { frente_id: FRENTE_ID, title: "Tarefa teste", status: "todo", assignee_person_ids: [PERSON_ID] };
const createAreaArgs = { operation_id: OP_ID, area_id: AREA_ID, title: "Tarefa teste", status: "todo", assignee_person_ids: [PERSON_ID] };
const updateArgs = { task_id: TASK_ID, assignee_person_ids: [PERSON_ID] };

const CREATED_DEADLOCK = `Tarefa criada (id ${TASK_ID}), mas não foi possível definir os responsáveis agora. Use update_task para ajustar; não recrie a tarefa.`;

// Sem marcadores internos nem person id (o id da tarefa criada é permitido).
function expectNoInternal(text: string) {
  for (const m of LEAK_MARKERS) expect(text).not.toContain(m);
  expect(text).not.toContain(PERSON_ID);
}

// Update: nem o id da tarefa aparece.
function expectNoLeak(text: string) {
  expectNoInternal(text);
  expect(text).not.toContain(TASK_ID);
}

describe("syncAssignees 40P01 — camada de ferramenta (:246, :299, :442)", () => {
  it("update_task (:442): 40P01 → mensagem fixa, 1 chamada ao rpc, sem ok", async () => {
    const { supabase, rpc } = makeSupabase(async () => ({ error: deadlockError() }));
    const r = await mcpUpdateTask(supabase, updateArgs);
    expect(r).toEqual({ ok: false, message: FIXED });
    expect(ASSIGNEES_DEADLOCK_PUBLIC_MESSAGE).toBe(FIXED);
    expectNoLeak(JSON.stringify(r));
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("create_task (:246): 40P01 → id da tarefa + 'não recrie', sem detalhe interno, 1 rpc", async () => {
    const { supabase, rpc } = makeSupabase(async () => ({ error: deadlockError() }));
    const r = await mcpCreateDeliveryTask(supabase, createDeliveryArgs);
    expect(r).toEqual({ ok: false, message: CREATED_DEADLOCK });
    expect(JSON.stringify(r)).toContain(TASK_ID);
    expect(JSON.stringify(r)).toContain("não recrie a tarefa");
    expectNoInternal(JSON.stringify(r));
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("create_area_task (:299): 40P01 → id da tarefa + 'não recrie', sem detalhe interno, 1 rpc", async () => {
    const { supabase, rpc } = makeSupabase(async () => ({ error: deadlockError() }));
    const r = await mcpCreateAreaTask(supabase, createAreaArgs);
    expect(r).toEqual({ ok: false, message: CREATED_DEADLOCK });
    expect(JSON.stringify(r)).toContain(TASK_ID);
    expect(JSON.stringify(r)).toContain("não recrie a tarefa");
    expectNoInternal(JSON.stringify(r));
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("controle positivo: rpc sem erro → ok (update e create)", async () => {
    const a = makeSupabase(async () => ({ error: null }));
    expect(await mcpUpdateTask(a.supabase, updateArgs)).toEqual({ ok: true, id: TASK_ID });
    expect(a.rpc).toHaveBeenCalledTimes(1);
    const b = makeSupabase(async () => ({ error: null }));
    expect(await mcpCreateDeliveryTask(b.supabase, createDeliveryArgs)).toEqual({ ok: true, id: TASK_ID, operation_id: OP_ID });
  });

  it("não-40P01 (PZ001) mantém a mensagem atual passando pela ferramenta", async () => {
    const pz = "Não foi possível registrar a atribuição. Tente novamente.";
    const u = makeSupabase(async () => ({ error: { code: "PZ001", message: pz } }));
    expect(await mcpUpdateTask(u.supabase, updateArgs)).toEqual({ ok: false, message: pz });
    const c = makeSupabase(async () => ({ error: { code: "PZ001", message: pz } }));
    expect(await mcpCreateDeliveryTask(c.supabase, createDeliveryArgs)).toEqual({
      ok: false,
      message: `Tarefa criada (id ${TASK_ID}), mas o responsável foi recusado: ${pz} Use update_task para ajustar; não recrie a tarefa.`,
    });
  });

  it("não-40P01 (42501 permissão) mantém a mensagem atual", async () => {
    const { supabase } = makeSupabase(async () => ({ error: { code: "42501", message: "permissão negada para responsável" } }));
    expect(await mcpUpdateTask(supabase, updateArgs)).toEqual({ ok: false, message: "permissão negada para responsável" });
  });

  it("erro sem code não é tratado como deadlock", async () => {
    const { supabase } = makeSupabase(async () => ({ error: { message: "deadlock detected" } }));
    expect(await mcpUpdateTask(supabase, updateArgs)).toEqual({ ok: false, message: "deadlock detected" });
  });
});

function call(name: string, args: Record<string, unknown>) {
  const req = new Request("http://localhost/api/mcp", {
    method: "POST",
    headers: { authorization: "Bearer tok-falso", "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name, arguments: args } }),
  });
  return POST(req as never);
}

describe("rota /api/mcp com 40P01 (resposta pública, cache)", () => {
  beforeEach(() => {
    (state.setCached as ReturnType<typeof vi.fn>).mockClear();
  });

  it.each([
    ["create_task (:246)", "create_task", { ...createDeliveryArgs, idempotency_key: "chave-create-0001" }],
    ["create_area_task (:299)", "create_area_task", { ...createAreaArgs, idempotency_key: "chave-area-00001" }],
  ])("%s pela rota: id da tarefa + 'não recrie', sem detalhe interno, 1 rpc, nada no cache", async (_l, tool, args) => {
    const { supabase, rpc } = makeSupabase(async () => ({ error: deadlockError() }));
    state.supabase = supabase;
    const res = await call(tool, args);
    const text = await res.text();
    const body = JSON.parse(text);
    expect(res.status).toBe(400);
    expect(body.error.message).toBe(CREATED_DEADLOCK);
    expect(body.result).toBeUndefined();
    expect(text).toContain(TASK_ID);
    expect(text).toContain("não recrie a tarefa");
    expectNoInternal(text);
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(state.setCached).not.toHaveBeenCalled();
  });

  it.each([
    ["update_task (:442)", "update_task", { ...updateArgs, idempotency_key: "chave-update-0001" }],
  ])("%s: resposta pública fixa, 1 rpc, nada no cache", async (_l, tool, args) => {
    const { supabase, rpc } = makeSupabase(async () => ({ error: deadlockError() }));
    state.supabase = supabase;
    const res = await call(tool, args);
    const text = await res.text();
    const body = JSON.parse(text);
    expect(res.status).toBe(400);
    expect(body.error.message).toBe(FIXED);
    expect(body.result).toBeUndefined();
    expectNoLeak(text);
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(state.setCached).not.toHaveBeenCalled();
  });

  it("controle positivo: sucesso grava cache uma vez (prova que o mock de cache funciona)", async () => {
    const { supabase, rpc } = makeSupabase(async () => ({ error: null }));
    state.supabase = supabase;
    const res = await call("update_task", { ...updateArgs, idempotency_key: "chave-update-0002" });
    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(state.setCached).toHaveBeenCalledTimes(1);
  });

  it("não-40P01 pela rota: mensagem PZ001 fixa preservada, sem cache", async () => {
    const pz = "Não foi possível registrar a atribuição. Tente novamente.";
    const { supabase } = makeSupabase(async () => ({ error: { code: "PZ001", message: pz } }));
    state.supabase = supabase;
    const res = await call("update_task", { ...updateArgs, idempotency_key: "chave-update-0003" });
    const body = await res.json();
    expect(res.status).toBe(400);
    expect(body.error.message).toBe(pz);
    expect(state.setCached).not.toHaveBeenCalled();
  });

  it("catch da rota (:133-136): exceção com detalhe interno → mensagem genérica fixa", async () => {
    const { supabase } = makeSupabase(async () => {
      throw Object.assign(new Error(`${LEAK.message} ${LEAK.details} ${LEAK.context}`), { code: "40P01" });
    });
    state.supabase = supabase;
    const res = await call("update_task", { ...updateArgs, idempotency_key: "chave-update-0004" });
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(JSON.parse(text).error.message).toBe("Erro interno ao executar ferramenta.");
    expectNoLeak(text);
    expect(state.setCached).not.toHaveBeenCalled();
  });
});
