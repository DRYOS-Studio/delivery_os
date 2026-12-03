import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  result: { data: null as { id: string } | null, error: null as { message: string } | null },
  revalidate: vi.fn(),
  select: vi.fn(),
  update: vi.fn(),
  eq: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("@/lib/auth/server", () => ({
  requireUserAction: async () => ({ ok: true, data: { id: "user" } }),
  requireAdminAction: vi.fn(),
}));
vi.mock("@/lib/db/queries/tasks", () => ({
  getTask: async () => ({ id: "task", operationId: "op", frenteId: "frente" }),
}));
vi.mock("@/lib/db/client", () => ({
  createServer: async () => ({
    from: () => ({
      update: (value: unknown) => {
        mocks.update(value);
        return {
          eq: (column: string, id: string) => {
            mocks.eq(column, id);
            return {
              ...mocks.result,
              select: (columns: string) => {
                mocks.select(columns);
                return { maybeSingle: async () => mocks.result };
              },
            };
          },
        };
      },
    }),
  }),
}));
import { changeTaskStatusAction } from "./tasks";

describe("changeTaskStatusAction — confirmação de UPDATE", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.result = { data: null, error: null };
  });

  it("recusa UPDATE sem linha retornada, mesmo sem erro, sem revalidar", async () => {
    const result = await changeTaskStatusAction("task", "doing");
    expect(result).toMatchObject({ ok: false, code: "not_updated" });
    if (!result.ok) expect(result.error).toContain("não foi alterada");
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });

  it("confirma a linha alterada antes de revalidar e devolver sucesso", async () => {
    mocks.result.data = { id: "task" };
    expect(await changeTaskStatusAction("task", "todo")).toEqual({ ok: true, data: { id: "task" } });
    expect(mocks.update).toHaveBeenCalledWith({ status: "todo" });
    expect(mocks.eq).toHaveBeenCalledWith("id", "task");
    expect(mocks.select).toHaveBeenCalledWith("id");
    expect(mocks.revalidate).toHaveBeenCalledWith("/tasks");
  });

  it("preserva a recusa do banco e não revalida", async () => {
    mocks.result.error = { message: "sem permissão" };
    expect(await changeTaskStatusAction("task", "done")).toMatchObject({ ok: false });
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });
});
