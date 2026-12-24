import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ inserts: [] as unknown[], updates: [] as unknown[], current: { id: "task", operationId: "op", frenteId: "f", areaId: null, taskKind: "design" } }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/server", () => ({ requireUserAction: async () => ({ ok: true, data: { id: "u" } }), requireAdminAction: vi.fn() }));
vi.mock("@/lib/db/queries/tasks", () => ({ getTask: async () => m.current }));
vi.mock("@/lib/notifications/task-whatsapp", () => ({
  notifyTaskAssignedWhatsAppFireAndForget: vi.fn(),
}));
vi.mock("@/lib/db/client", () => ({
  createServer: async () => ({
    rpc: async () => ({ error: null }),
    from: (table: string) => {
      if (table === "task_assignees") {
        return {
          select: () => ({
            eq: async () => ({ data: [], error: null }),
          }),
        };
      }
      return {
        select: () => ({ eq: () => ({ single: async () => ({ data: { operation_id: "op" }, error: null }) }) }),
        insert: (v: unknown) => { m.inserts.push([table, v]); return { select: () => ({ single: async () => ({ data: { id: "new", operation_id: "op" }, error: null }) }) }; },
        update: (v: unknown) => { m.updates.push([table, v]); return { eq: () => ({ select: () => ({ maybeSingle: async () => ({ data: { id: "task" }, error: null }) }) }) }; },
      };
    },
  }),
}));
import { createTaskAction, updateTaskAction } from "./tasks";

function fd(values: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
}
const design = { title: "Peça", status: "todo", task_kind: "design", design_briefing: "B", design_copy: "C", design_format: "Post", design_dimensions: "1080", design_quantity: "2", design_reviewer_id: "22222222-2222-4222-8222-222222222222" };

describe("tarefas Geral/Design — actions", () => {
  beforeEach(() => { m.inserts = []; m.updates = []; });
  it("cria design com campos tipados no mesmo insert", async () => {
    expect(await createTaskAction("f", fd(design))).toMatchObject({ ok: true });
    expect(m.inserts[0]).toEqual(["tasks", expect.objectContaining({ task_kind: "design", design_quantity: 2, design_reviewer_id: design.design_reviewer_id, design_briefing: "B" })]);
  });
  it("cria geral sem campos de design", async () => {
    await createTaskAction("f", fd({ title: "Geral", status: "todo" }));
    expect(m.inserts[0]).toEqual(["tasks", expect.objectContaining({ task_kind: "general", design_briefing: null, design_reviewer_id: null })]);
  });
  it("edição sem task_kind (formulário antigo) não converte design em geral nem apaga briefing", async () => {
    expect(await updateTaskAction("task", fd({ title: "Peça", status: "doing" }))).toMatchObject({ ok: true });
    const patch = (m.updates[0] as [string, Record<string, unknown>])[1];
    expect(patch).not.toHaveProperty("task_kind");
    expect(patch).not.toHaveProperty("design_briefing");
  });
  it("update sem linha confirmada não devolve sucesso", async () => {
    const mod = await import("@/lib/db/client");
    const original = mod.createServer;
    vi.spyOn(mod, "createServer").mockImplementationOnce(async () => {
      const c = await original();
      return {
        ...c,
        from: (table: string) => {
          if (table === "task_assignees") {
            return {
              select: () => ({
                eq: async () => ({ data: [], error: null }),
              }),
            };
          }
          return {
            update: () => ({
              eq: () => ({
                select: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              }),
            }),
          };
        },
      } as unknown as Awaited<ReturnType<typeof original>>;
    });
    expect(await updateTaskAction("task", fd({ title: "Peça", status: "doing" }))).toMatchObject({ ok: false, code: "not_updated" });
  });
});
