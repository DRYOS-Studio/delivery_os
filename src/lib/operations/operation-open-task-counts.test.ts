import { describe, expect, it } from "vitest";
import {
  aggregateOperationTaskCounts,
  type OperationTaskCountRow,
} from "@/lib/operations/operation-open-task-counts";
import { defaultTaskStatusCatalog } from "@/lib/tasks/task-status-catalog";

const catalog = defaultTaskStatusCatalog();

function row(
  operationId: string,
  status: string,
  dueDate: string | null = null,
): OperationTaskCountRow {
  return { operationId, status, dueDate };
}

describe("aggregateOperationTaskCounts", () => {
  it("conta abertas, atrasadas, bloqueadas e aguardando cliente", () => {
    const rows: OperationTaskCountRow[] = [
      row("op1", "todo", "2026-12-20"),
      row("op1", "doing", "2026-12-30"),
      row("op1", "blocked"),
      row("op1", "waiting_client"),
      row("op1", "done", "2026-12-01"),
      row("op2", "review", null),
    ];
    const result = aggregateOperationTaskCounts(rows, catalog, "2026-12-29");
    expect(result.op1).toEqual({
      open: 4,
      overdue: 1,
      blocked: 1,
      waitingClient: 1,
    });
    expect(result.op2).toEqual({
      open: 1,
      overdue: 0,
      blocked: 0,
      waitingClient: 0,
    });
  });

  it("não conta prazo futuro como atrasada", () => {
    const result = aggregateOperationTaskCounts(
      [row("op1", "todo", "2027-01-01")],
      catalog,
      "2026-12-29",
    );
    expect(result.op1?.overdue).toBe(0);
  });
});