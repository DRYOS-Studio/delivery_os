import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/db/client", () => ({ createServer: vi.fn() }));
import { taskStatusEnum } from "@/lib/validators/task";
import { isOpenStatus, OPEN_STATUSES } from "@/lib/db/queries/tasks";
import { groupTasksForKanban, KANBAN_COLUMNS } from "@/lib/tasks/tasks-view";
import { Constants } from "@/lib/db/types";

describe("review — status aditivo aberto", () => {
  it("aceita review sem remover valores antigos", () => {
    for (const status of ["todo", "doing", "blocked", "review", "done"]) {
      expect(taskStatusEnum.safeParse(status).success, status).toBe(true);
      expect(Constants.public.Enums.task_status).toContain(status);
    }
  });
  it("inclui review nas abertas e na quinta coluna do Kanban", () => {
    expect(OPEN_STATUSES).toContain("review");
    expect(KANBAN_COLUMNS.map(c => c.status)).toEqual(["todo", "doing", "blocked", "review", "done"]);
    const value = taskStatusEnum.parse("review");
    expect(isOpenStatus(value)).toBe(true);
    const task = { status: value, dueDate: null, createdAt: "2026-12-03" };
    expect(groupTasksForKanban([task])[value]).toEqual([task]);
  });
});
