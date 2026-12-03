import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ removeFails: false, deletedComment: true, calls: [] as string[] }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/server", () => ({
  requireUserAction: async () => ({ ok: true, data: { id: "u" } }),
  requireAdminAction: async () => ({ ok: false, error: "x" }),
  getProfile: async () => ({ user: { id: "u" }, role: "member", personId: null }),
}));
vi.mock("@/lib/db/queries/tasks", () => ({ getTask: async () => ({ id: "t", operationId: "op", frenteId: "f" }) }));
vi.mock("@/lib/db/client", () => ({
  createServer: async () => ({
    storage: { from: () => ({ remove: async (p: string[]) => { m.calls.push("remove"); return m.removeFails ? { data: null, error: { message: "x" } } : { data: p.map((name) => ({ name })), error: null }; } }) },
    from: (table: string) => ({
      select: () => ({
        eq: () => table === "task_files"
          ? { eq: async () => ({ data: [{ id: "f1", storage_path: "t/f1" }], error: null }) }
          : { maybeSingle: async () => ({ data: { author_profile_id: "u" }, error: null }) },
      }),
      delete: () => table === "task_files"
        ? { in: () => ({ select: async () => { m.calls.push("delete-files"); return { data: [{ id: "f1" }], error: null }; } }) }
        : { eq: () => ({ select: () => ({ maybeSingle: async () => { m.calls.push("delete-comment"); return { data: m.deletedComment ? { id: "c" } : null, error: null }; } }) }) },
    }),
  }),
}));
import { deleteTaskCommentAction } from "./comments";

describe("apagar comentário com arquivos (DRY-291)", () => {
  beforeEach(() => { m.removeFails = false; m.deletedComment = true; m.calls = []; });
  it("remove objetos e metadados antes do comentário", async () => {
    expect(await deleteTaskCommentAction("c", "t")).toEqual({ ok: true, data: { id: "c" } });
    expect(m.calls).toEqual(["remove", "delete-files", "delete-comment"]);
  });
  it("falha nos arquivos mantém o comentário", async () => {
    m.removeFails = true;
    expect(await deleteTaskCommentAction("c", "t")).toMatchObject({ ok: false, code: "cleanup_failed" });
    expect(m.calls).not.toContain("delete-comment");
  });
  it("delete sem linha confirmada não é sucesso", async () => {
    m.deletedComment = false;
    expect(await deleteTaskCommentAction("c", "t")).toMatchObject({ ok: false, code: "not_updated" });
  });
});
