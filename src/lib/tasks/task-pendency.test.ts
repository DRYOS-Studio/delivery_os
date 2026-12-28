import { describe, expect, it } from "vitest";
import {
  parseTaskPendencyParams,
  rowMatchesPendencyFilters,
  taskIsSemResponsavel,
} from "@/lib/tasks/task-pendency";

describe("parseTaskPendencyParams", () => {
  it("aceita valores válidos e deduplica", () => {
    expect(parseTaskPendencyParams(["sem_prazo", "sem_responsavel", "sem_prazo"])).toEqual([
      "sem_prazo",
      "sem_responsavel",
    ]);
    expect(parseTaskPendencyParams("lixo")).toEqual([]);
  });
});

describe("taskIsSemResponsavel", () => {
  const parentMap = new Map([["p1", 1]]);

  it("subtarefa herda responsável da mãe", () => {
    expect(
      taskIsSemResponsavel(
        { id: "c1", parent_task_id: "p1", assigneeLinks: [] },
        parentMap,
      ),
    ).toBe(false);
  });

  it("tarefa aberta sem dono próprio nem na mãe", () => {
    expect(
      taskIsSemResponsavel(
        { id: "t1", parent_task_id: null, assigneeLinks: [] },
        parentMap,
      ),
    ).toBe(true);
  });
});

describe("rowMatchesPendencyFilters", () => {
  it("exige todas as pendências ativas", () => {
    const parentMap = new Map<string, number>();
    const row = {
      id: "t1",
      parent_task_id: null,
      due_date: null,
      assigneeLinks: [] as { person_id: string }[],
    };
    expect(
      rowMatchesPendencyFilters(row, ["sem_prazo", "sem_responsavel"], parentMap),
    ).toBe(true);
    expect(rowMatchesPendencyFilters(row, ["sem_prazo"], parentMap)).toBe(true);
    expect(
      rowMatchesPendencyFilters(
        { ...row, due_date: "2026-12-01" },
        ["sem_prazo"],
        parentMap,
      ),
    ).toBe(false);
  });
});