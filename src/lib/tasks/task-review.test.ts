import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/db/client", () => ({ createServer: vi.fn() }));
import { taskStatusEnum } from "@/lib/validators/task";
import { isOpenStatus } from "@/lib/db/queries/tasks";
import { buildKanbanColumns, groupTasksForKanban } from "@/lib/tasks/tasks-view";
import {
  defaultTaskStatusCatalog,
  openStatusKeys,
} from "@/lib/tasks/task-status-catalog";

const catalog = defaultTaskStatusCatalog();

describe("catálogo de status de tarefa", () => {
  it("aceita status legados e waiting_client no validador padrão", () => {
    for (const status of [
      "todo",
      "doing",
      "waiting_client",
      "blocked",
      "review",
      "done",
    ]) {
      expect(taskStatusEnum.safeParse(status).success, status).toBe(true);
    }
  });

  it("inclui review nas abertas e waiting_client no Kanban", () => {
    const open = openStatusKeys(catalog);
    expect(open).toContain("review");
    expect(open).toContain("waiting_client");
    expect(buildKanbanColumns(catalog).map((c) => c.status)).toContain(
      "waiting_client",
    );
    const value = taskStatusEnum.parse("review");
    expect(isOpenStatus(value, catalog)).toBe(true);
    const task = { status: value, dueDate: null, createdAt: "2026-12-03" };
    expect(groupTasksForKanban([task], catalog)[value]).toEqual([task]);
  });
});