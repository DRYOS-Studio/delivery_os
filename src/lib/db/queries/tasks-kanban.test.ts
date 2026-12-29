import { beforeEach, describe, expect, it, vi } from "vitest";
import { assigneeDisplayName } from "@/lib/utils/task-assignees";
import { kanbanDoneSinceIso } from "@/lib/tasks/tasks-view";

const mocks = vi.hoisted(() => ({ createServer: vi.fn() }));
vi.mock("@/lib/db/client", () => ({ createServer: mocks.createServer }));
import {
  defaultTaskStatusCatalog,
  openStatusKeys,
} from "@/lib/tasks/task-status-catalog";

const openKeys = openStatusKeys(defaultTaskStatusCatalog());
import { listKanbanTasks, listTasks, TASKS_PAGE_LIMIT } from "./tasks";

type Result = { data: unknown[] | null; error: { message: string } | null };
type Request = { table: string; calls: Array<[string, ...unknown[]]> };
function supabaseMock(open: Result, done: Result, assigned: Result = { data: [], error: null }) {
  const requests: Request[] = [];
  let taskQuery = 0;
  mocks.createServer.mockResolvedValue({
    from(table: string) {
      const request: Request = { table, calls: [] };
      requests.push(request);
      if (table === "task_status_catalog") {
        const catalog = defaultTaskStatusCatalog().map((c) => ({
          key: c.key,
          label: c.label,
          pill_variant: c.pillVariant,
          sort_order: c.sortOrder,
          semantic_category: c.semanticCategory,
          is_system: c.isSystem,
          is_active: c.isActive,
          archived_at: c.archivedAt,
        }));
        return {
          select: () => ({
            order: () => ({
              then: (resolve: (value: Result) => unknown) =>
                Promise.resolve(result(catalog)).then(resolve),
            }),
          }),
        };
      }
      const queryResult =
        table === "task_assignees" ? assigned : taskQuery++ === 0 ? open : done;
      const chain = {
        select: (value: string) => record("select", value),
        eq: (column: string, value: unknown) => record("eq", column, value),
        is: (column: string, value: unknown) => record("is", column, value),
        in: (column: string, value: unknown) => record("in", column, value),
        or: (value: string) => record("or", value),
        gte: (column: string, value: unknown) => record("gte", column, value),
        order: (column: string, value: unknown) => record("order", column, value),
        limit: (value: number) => record("limit", value),
        then: (resolve: (value: Result) => unknown) =>
          Promise.resolve(queryResult).then(resolve),
      };
      function record(method: string, ...args: unknown[]) {
        request.calls.push([method, ...args]);
        return chain;
      }
      return chain;
    },
  });
  return requests;
}
function row(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id, title: id, status: "todo", frente_id: "frente", operation_id: "op", area_id: null,
    area: null, description: null, parent_task_id: null, start_date: null, due_date: null,
    tags: null, quick_win_id: null, sla_incident_id: null,
    created_at: "2026-12-01", updated_at: "2026-12-01", completed_at: null,
    assignees: [], assigneeLinks: [], frente: { name: "Frente fictícia" },
    operation: { id: "op", name: "Operação fictícia", client: { name: "Cliente fictício" } },
    ...overrides,
  };
}
const result = (data: unknown[]): Result => ({ data, error: null });
const since = kanbanDoneSinceIso("2026-12-03");

describe("listKanbanTasks — consulta real com Supabase simulado (não banco real)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("herda subtarefa sem responsável, exclui delegada mesmo com pessoa invisível e falha fechado sem links", async () => {
    const requests = supabaseMock(result([
      row("pai", { assigneeLinks: [{ person_id: "p" }] }),
      row("herdada", { parent_task_id: "pai" }),
      row("delegada", { parent_task_id: "pai", assignees: [], assigneeLinks: [{ person_id: "outra" }] }),
      row("sem-links", { parent_task_id: "pai", assigneeLinks: null }),
      row("malformada", { parent_task_id: "pai", assigneeLinks: undefined }),
    ]), result([row("concluída-herdada", { parent_task_id: "pai", status: "done", completed_at: since })]),
    result([{ task_id: "pai" }]));
    const data = await listKanbanTasks("p", undefined, since);
    expect(data.tasks.map((t) => t.id)).toEqual(["pai", "herdada", "concluída-herdada"]);
    expect(requests[0]).toEqual({ table: "task_assignees", calls: [["select", "task_id"], ["eq", "person_id", "p"]] });
    for (const req of requests.filter((r) => r.table === "tasks")) {
      expect(req.calls).toContainEqual(["or", "id.in.(pai),parent_task_id.in.(pai)"]);
      expect(req.calls[0]?.[1]).toContain("assigneeLinks:task_assignees ( person_id )");
    }
  });

  it("inclui tarefa de área sem Frente e mantém pessoa externa marcada, sem contatos", async () => {
    const requests = supabaseMock(result([row("área", {
      area_id: "area", area: [{ id: "area", name: "Design" }], frente_id: null, frente: null,
      assignees: [{ person: { id: "externa", name: "Pessoa fictícia", kind: "external" } }],
    })]), result([]));
    const data = await listKanbanTasks(undefined, undefined, since);
    expect(data.tasks[0]).toMatchObject({ areaId: "area", area: { name: "Design" }, frenteId: null });
    const person = data.tasks[0]?.assignees[0];
    if (!person) throw new Error("Responsável ausente");
    expect(assigneeDisplayName(person)).toBe("Pessoa fictícia (externo)");
    expect(Object.keys(person).sort()).toEqual(["id", "kind", "name"]);
    for (const req of requests) {
      const select = req.calls[0]?.[1];
      expect(select).not.toContain("frentes!fk_tasks_frente_id!inner");
      expect(select).not.toContain("assigneeLinks");
      expect(select).not.toMatch(/email|phone|contact/);
    }
  });

  it("aplica escopo e exclui operações arquivadas nas DUAS requisições pelo join de Operação", async () => {
    const requests = supabaseMock(result([]), result([]));
    await listKanbanTasks(undefined, { clientId: "client", operationId: "op", frenteId: "frente" }, since);
    expect(requests).toHaveLength(2);
    for (const req of requests) {
      expect(req.calls[0]?.[1]).toContain("operation:operations!fk_tasks_operation_id!inner");
      expect(req.calls).toContainEqual(["is", "operation.archived_at", null]);
      expect(req.calls).toContainEqual(["eq", "operation.client_id", "client"]);
      expect(req.calls).toContainEqual(["eq", "operation_id", "op"]);
      expect(req.calls).toContainEqual(["eq", "frente_id", "frente"]);
    }
  });

  it("separa abertas e concluídas por completed_at nos últimos 30 dias, não por prazo", async () => {
    const requests = supabaseMock(result([]), result([]));
    await listKanbanTasks(undefined, undefined, since);
    expect(since).toBe("2026-11-03T00:00:00-03:00");
    expect(requests[0]?.calls).toContainEqual(["in", "status", openKeys]);
    expect(requests[0]?.calls).toContainEqual(["order", "due_date", { ascending: true, nullsFirst: false }]);
    expect(requests[0]?.calls).toContainEqual(["order", "created_at", { ascending: false }]);
    expect(requests[1]?.calls).toContainEqual(["eq", "status", "done"]);
    expect(requests[1]?.calls).toContainEqual(["gte", "completed_at", since]);
    expect(requests[1]?.calls).toContainEqual(["order", "completed_at", { ascending: false }]);
    expect(requests[1]?.calls.some((c) => c[0] === "gte" && c[1] === "due_date")).toBe(false);
  });

  it.each([[200, 200, false, false], [201, 200, true, false], [200, 201, false, true], [201, 201, true, true]])(
    "limita cada consulta + sentinela e corta resultados (%i abertas, %i concluídas)",
    async (opens, dones, openTruncated, doneTruncated) => {
      const requests = supabaseMock(
        result(Array.from({ length: opens }, (_, i) => row(`open-${i}`))),
        result(Array.from({ length: dones }, (_, i) => row(`done-${i}`, { status: "done" }))),
      );
      const data = await listKanbanTasks(undefined, undefined, since);
      expect(data).toMatchObject({ openTruncated, doneTruncated });
      expect(data.tasks.filter((t) => t.status !== "done")).toHaveLength(200);
      expect(data.tasks.filter((t) => t.status === "done")).toHaveLength(200);
      for (const req of requests) expect(req.calls).toContainEqual(["limit", TASKS_PAGE_LIMIT + 1]);
    },
  );

  it("sem tarefas atribuídas, retorna vazio sem consultar tasks", async () => {
    const requests = supabaseMock(result([]), result([]));
    expect(await listKanbanTasks("p", undefined, since)).toEqual({ tasks: [], openTruncated: false, doneTruncated: false });
    expect(requests.map((r) => r.table)).toEqual(["task_assignees"]);
  });

  it("trata dados nulos como vazio", async () => {
    supabaseMock({ data: null, error: null }, { data: null, error: null });
    expect(await listKanbanTasks(undefined, undefined, since)).toEqual({ tasks: [], openTruncated: false, doneTruncated: false });
  });

  it.each(["open", "done", "assigned"])("propaga erro na consulta %s sem sucesso parcial", async (which) => {
    const error = { data: null, error: { message: "consulta recusada" } };
    supabaseMock(which === "open" ? error : result([]), which === "done" ? error : result([]), which === "assigned" ? error : result([{ task_id: "pai" }]));
    await expect(listKanbanTasks(which === "assigned" ? "p" : undefined, undefined, since)).rejects.toThrow(
      which === "assigned" ? "resolveAssignedTaskIds: consulta recusada" : "listKanbanTasks: consulta recusada",
    );
  });
});

function supabaseListTasksMock(
  list: Result,
  assigned: Result = result([{ task_id: "pai" }]),
) {
  const requests: Request[] = [];
  mocks.createServer.mockResolvedValue({
    from(table: string) {
      const request: Request = { table, calls: [] };
      requests.push(request);
      if (table === "task_status_catalog") {
        const catalog = defaultTaskStatusCatalog().map((c) => ({
          key: c.key,
          label: c.label,
          pill_variant: c.pillVariant,
          sort_order: c.sortOrder,
          semantic_category: c.semanticCategory,
          is_system: c.isSystem,
          is_active: c.isActive,
          archived_at: c.archivedAt,
        }));
        return {
          select: () => ({
            order: () => ({
              then: (resolve: (value: Result) => unknown) =>
                Promise.resolve(result(catalog)).then(resolve),
            }),
          }),
        };
      }
      const chain = {
        select: (value: string) => {
          request.calls.push(["select", value]);
          if (table === "tasks") {
            expect(value).not.toContain("description");
            expect(value).not.toContain("design_briefing");
          }
          return chain;
        },
        eq: (column: string, value: unknown) => {
          request.calls.push(["eq", column, value]);
          return chain;
        },
        is: (column: string, value: unknown) => {
          request.calls.push(["is", column, value]);
          return chain;
        },
        in: (column: string, value: unknown) => {
          request.calls.push(["in", column, value]);
          return chain;
        },
        or: (value: string) => {
          request.calls.push(["or", value]);
          return chain;
        },
        order: (column: string, value: unknown) => {
          request.calls.push(["order", column, value]);
          return chain;
        },
        limit: (value: number) => {
          request.calls.push(["limit", value]);
          return chain;
        },
        then: (resolve: (value: Result) => unknown) =>
          Promise.resolve(table === "task_assignees" ? assigned : list).then(
            resolve,
          ),
      };
      return chain;
    },
  });
  return requests;
}

describe("listTasks — C2 select enxuto e paridade de herança", () => {
  beforeEach(() => vi.clearAllMocks());

  it("herda subtarefa sem responsável na listagem", async () => {
  supabaseListTasksMock(result([
    row("pai", { assigneeLinks: [{ person_id: "p" }] }),
    row("herdada", { parent_task_id: "pai" }),
  ]));
  const data = await listTasks("open", "p");
  expect(data.map((t) => t.id).sort()).toEqual(["herdada", "pai"]);
  expect(data[0]?.description).toBeNull();
  });
});
