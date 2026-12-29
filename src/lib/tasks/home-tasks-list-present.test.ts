import { describe, expect, it, vi } from "vitest";
import type { CrossFrenteTaskRow } from "@/lib/db/queries/tasks";

vi.mock("@/lib/db/queries/activity", () => ({
  latestWaitingClientStatusEvents: vi.fn(async () => []),
}));

vi.mock("@/lib/db/queries/tasks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db/queries/tasks")>();
  return {
    ...actual,
    getSubtaskTotalsByParentIds: vi.fn(async () => {
      throw new Error("Home não deve buscar subtarefas");
    }),
  };
});

import { buildHomeTasksListPresentation } from "@/lib/tasks/tasks-list-present";

function row(
  id: string,
  status: CrossFrenteTaskRow["status"] = "todo",
): CrossFrenteTaskRow {
  return {
    id,
    taskKind: "general",
    design: null,
    frenteId: "f",
    operationId: "o",
    areaId: null,
    area: null,
    title: id,
    description: null,
    status,
    assignees: [],
    parentTaskId: null,
    startDate: null,
    dueDate: null,
    tags: null,
    quickWinId: null,
    slaIncidentId: null,
    sourceMeetingId: null,
    sourceMeetingTitle: null,
    createdAt: "2026-01-01T12:00:00Z",
    updatedAt: "2026-01-01T12:00:00Z",
    completedAt: null,
    frenteName: "F",
    operationName: "Op",
    clientName: "Cli",
  };
}

describe("buildHomeTasksListPresentation", () => {
  it("separa faixas sem consultar subtarefas", async () => {
    const tasks = [row("exec", "doing"), row("w", "waiting_client")];
    const result = await buildHomeTasksListPresentation(tasks, "open", "2026-01-10");
    expect(result.executionTasks.map((t) => t.id)).toEqual(["exec"]);
    expect(result.waitingClientTasks.map((t) => t.id)).toEqual(["w"]);
  });
});