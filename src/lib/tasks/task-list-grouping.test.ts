import { describe, expect, it } from "vitest";
import {
  childTasksInList,
  parentIdsForSubtaskTotals,
  splitWaitingClientBand,
  topLevelTasksInList,
} from "@/lib/tasks/task-list-grouping";
import type { CrossFrenteTaskRow } from "@/lib/db/queries/tasks";

function row(
  id: string,
  extra: Partial<CrossFrenteTaskRow> = {},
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
    status: "todo",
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
    ...extra,
  };
}

describe("task-list-grouping", () => {
  it("agrupa filha órfã como top-level quando a mãe não está no resultado", () => {
    const tasks = [row("filha", { parentTaskId: "mae-fora" })];
    expect(topLevelTasksInList(tasks)).toEqual([tasks[0]]);
  });

  it("filha com mãe visível não é top-level", () => {
    const tasks = [row("mae"), row("filha", { parentTaskId: "mae" })];
    expect(topLevelTasksInList(tasks).map((t) => t.id)).toEqual(["mae"]);
    expect(childTasksInList(tasks, "mae").map((t) => t.id)).toEqual(["filha"]);
  });

  it("parentIdsForSubtaskTotals inclui só mães top-level", () => {
    const tasks = [
      row("mae"),
      row("filha", { parentTaskId: "mae" }),
      row("solta", { parentTaskId: "ausente" }),
    ];
    expect(parentIdsForSubtaskTotals(tasks).sort()).toEqual(["mae", "solta"]);
  });

  it("splitWaitingClientBand separa só na aba abertas", () => {
    const tasks = [
      row("w", { status: "waiting_client" }),
      row("b", { status: "blocked" }),
      row("d", { status: "done" }),
    ];
    const open = splitWaitingClientBand(tasks, "open");
    expect(open.waitingClient.map((t) => t.id)).toEqual(["w"]);
    expect(open.execution.map((t) => t.id)).toEqual(["b", "d"]);
    const all = splitWaitingClientBand(tasks, "all");
    expect(all.waitingClient).toHaveLength(0);
    expect(all.execution).toHaveLength(3);
  });
});