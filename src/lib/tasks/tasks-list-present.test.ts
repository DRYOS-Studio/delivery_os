import { describe, expect, it, vi } from "vitest";
import type { CrossFrenteTaskRow } from "@/lib/db/queries/tasks";

vi.mock("@/lib/db/queries/activity", () => ({
  latestWaitingClientStatusEvents: vi.fn(async () => []),
}));

vi.mock("@/lib/db/queries/tasks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db/queries/tasks")>();
  return {
    ...actual,
    getSubtaskTotalsByParentIds: vi.fn(async () => ({
      mae: { done: 1, total: 2 },
    })),
  };
});

import { buildTasksListPresentation } from "@/lib/tasks/tasks-list-present";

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

describe("buildTasksListPresentation", () => {
  it("anexa totais de subtarefa e separa faixa aguardando cliente", async () => {
    const tasks = [
      row("mae"),
      row("w", "waiting_client"),
      row("exec", "doing"),
    ];
    const result = await buildTasksListPresentation(tasks, "open", "2026-01-10");
    expect(result.subtaskTotals.mae).toEqual({ done: 1, total: 2 });
    expect(result.waitingClientTasks.map((t) => t.id)).toEqual(["w"]);
    expect(result.executionTasks.map((t) => t.id)).toEqual(["mae", "exec"]);
    expect(result.stalledLabelByTaskId.w).toBeDefined();
    expect(result.executionSections?.overdue).toEqual([]);
    expect(result.executionSections?.today).toEqual([]);
    expect(result.executionSections?.inProgress.map((t) => t.id).sort()).toEqual(
      ["exec", "mae"],
    );
  });

  it("não monta seções de urgência fora da aba abertas", async () => {
    const tasks = [row("done", "done")];
    const result = await buildTasksListPresentation(tasks, "done", "2026-01-10");
    expect(result.executionSections).toBeNull();
  });
});