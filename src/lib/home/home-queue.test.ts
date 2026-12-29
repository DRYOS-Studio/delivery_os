import { describe, expect, it } from "vitest";
import type { CrossFrenteTaskRow } from "@/lib/db/queries/tasks";
import {
  countHomeQueueTotals,
  splitHomeExecutionQueue,
} from "@/lib/home/home-queue";

const TODAY = "2026-06-10";

function row(
  id: string,
  opts: Partial<CrossFrenteTaskRow> = {},
): CrossFrenteTaskRow {
  return {
    id,
    title: id,
    status: "todo",
    dueDate: null,
    createdAt: "2026-06-01T12:00:00Z",
    taskKind: "general",
    parentTaskId: null,
    assignees: [],
    operationId: "op-1",
    operationName: "Op",
    clientName: "Cliente",
    frenteId: "fr-1",
    frenteName: "Frente",
    area: null,
    startDate: null,
    ...opts,
  } as CrossFrenteTaskRow;
}

describe("splitHomeExecutionQueue", () => {
  it("separa atrasadas, hoje e em andamento; exclui waiting_client da entrada", () => {
    const execution = [
      row("late", { dueDate: "2026-06-08", status: "doing" }),
      row("today", { dueDate: "2026-06-10" }),
      row("future", { dueDate: "2026-06-20", status: "blocked" }),
      row("noprazo", { dueDate: null, status: "doing" }),
    ];
    const sections = splitHomeExecutionQueue(execution, TODAY, 10);
    expect(sections.overdue.map((t) => t.id)).toEqual(["late"]);
    expect(sections.today.map((t) => t.id)).toEqual(["today"]);
    expect(sections.inProgress.map((t) => t.id)).toEqual(["future", "noprazo"]);
  });

  it("contagens do subtítulo batem com a fila de execução", () => {
    const execution = [
      row("late", { dueDate: "2026-06-01" }),
      row("today", { dueDate: TODAY }),
    ];
    const waiting = [row("w", { status: "waiting_client" })];
    const counts = countHomeQueueTotals(execution, waiting, TODAY);
    expect(counts).toEqual({ overdue: 1, today: 1, waitingClient: 1 });
  });
});