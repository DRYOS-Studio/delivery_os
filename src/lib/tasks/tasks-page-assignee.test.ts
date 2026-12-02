import { describe, expect, it } from "vitest";
import {
  assigneeFilterOptionLabel,
  memberCanUseAssigneeFilter,
  resolveTasksPageAssignee,
} from "@/lib/tasks/tasks-page-assignee";

const MY_ID = "a1abc941-2cc7-4796-94e3-86ff71203a86";

describe("resolveTasksPageAssignee", () => {
  it("membro sem param na URL filtra pelas próprias tarefas", () => {
    expect(resolveTasksPageAssignee(undefined, MY_ID)).toEqual({
      effectiveAssignee: MY_ID,
      selectedAssignee: MY_ID,
    });
  });

  it("membro com assignee=all lista todos os responsáveis visíveis", () => {
    expect(resolveTasksPageAssignee("all", MY_ID)).toEqual({
      effectiveAssignee: undefined,
      selectedAssignee: "all",
    });
  });

  it("membro sem person_id no profile cai em Todos", () => {
    expect(resolveTasksPageAssignee(undefined, null)).toEqual({
      effectiveAssignee: undefined,
      selectedAssignee: "all",
    });
  });
});

describe("memberCanUseAssigneeFilter", () => {
  it("membro com própria pessoa na lista consegue usar o filtro", () => {
    expect(
      memberCanUseAssigneeFilter("member", MY_ID, [
        { id: MY_ID },
        { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" },
      ]),
    ).toBe(true);
  });

  it("membro sem si na lista não consegue filtrar minhas tarefas", () => {
    expect(
      memberCanUseAssigneeFilter("member", MY_ID, [
        { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" },
      ]),
    ).toBe(false);
  });
});

describe("assigneeFilterOptionLabel", () => {
  it("marca a opção do usuário como minhas tarefas", () => {
    expect(assigneeFilterOptionLabel("Jotace", MY_ID, MY_ID)).toBe(
      "Jotace (minhas tarefas)",
    );
  });
});