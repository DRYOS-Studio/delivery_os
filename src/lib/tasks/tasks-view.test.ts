import { describe, expect, it } from "vitest";
import {
  groupTasksForKanban,
  kanbanDoneListHref,
  kanbanMoveErrorMessage,
  taskEditHref,
  kanbanDoneSinceIso,
  parseTasksView,
  resolveTasksView,
  resolveStatusAfterCycleAttempt,
  listStatusCycleErrorMessage,
  tasksViewHref,
} from "@/lib/tasks/tasks-view";
import { defaultTaskStatusCatalog } from "@/lib/tasks/task-status-catalog";

const catalog = defaultTaskStatusCatalog();

describe("parseTasksView / resolveTasksView", () => {
  it("aceita lista e kanban; calendario legado vira lista", () => {
    expect(parseTasksView("lista")).toBe("lista");
    expect(parseTasksView("kanban")).toBe("kanban");
    expect(parseTasksView("calendario")).toBe("lista");
    expect(parseTasksView("board")).toBeNull();
    expect(parseTasksView(undefined)).toBeNull();
  });

  it("URL vence a escolha lembrada", () => {
    expect(resolveTasksView("lista", "kanban")).toBe("lista");
  });

  it("sem URL usa a lembrada; sem nenhuma, lista", () => {
    expect(resolveTasksView(undefined, "kanban")).toBe("kanban");
    expect(resolveTasksView(undefined, "lixo")).toBe("lista");
    expect(resolveTasksView(undefined, undefined)).toBe("lista");
  });

  it("cookie calendario legado abre em lista", () => {
    expect(resolveTasksView(undefined, "calendario")).toBe("lista");
  });

  it("URL inválida cai na lembrada", () => {
    expect(resolveTasksView("xyz", "kanban")).toBe("kanban");
  });
});

describe("resolveStatusAfterCycleAttempt", () => {
  it("rollback quando a mutação falha", () => {
    expect(resolveStatusAfterCycleAttempt("todo", "doing", false)).toBe("todo");
    expect(resolveStatusAfterCycleAttempt("doing", "done", true)).toBe("done");
  });
});

describe("listStatusCycleErrorMessage", () => {
  it("formata erro do servidor", () => {
    expect(
      listStatusCycleErrorMessage("Tarefa X", "Fazendo", "changeTaskStatusAction: not_updated"),
    ).toBe(
      "Não foi possível alterar o status de “Tarefa X” para Fazendo: not_updated.",
    );
  });
});

describe("tasksViewHref", () => {
  it("preserva todos os outros params e troca só view", () => {
    const href = tasksViewHref(
      "filter=done&assignee=all&client_id=c1&view=lista",
      "kanban",
    );
    const qs = new URLSearchParams(href.split("?")[1]);
    expect(href.startsWith("/tasks?")).toBe(true);
    expect(qs.get("view")).toBe("kanban");
    expect(qs.get("filter")).toBe("done");
    expect(qs.get("assignee")).toBe("all");
    expect(qs.get("client_id")).toBe("c1");
  });

  it("lista vai explícita na URL (não depende do cookie)", () => {
    expect(tasksViewHref("", "lista")).toBe("/tasks?view=lista");
  });
});

describe("kanbanDoneListHref", () => {
  it("leva à lista de concluídas mantendo responsável e escopo", () => {
    const href = kanbanDoneListHref(
      "view=kanban&assignee=p1&operation_id=o1&filter=open",
    );
    const qs = new URLSearchParams(href.split("?")[1]);
    expect(qs.get("view")).toBe("lista");
    expect(qs.get("filter")).toBe("done");
    expect(qs.get("assignee")).toBe("p1");
    expect(qs.get("operation_id")).toBe("o1");
  });
});

describe("kanbanDoneSinceIso", () => {
  it("30 dias antes de hoje, meia-noite de São Paulo, atravessando mês", () => {
    expect(kanbanDoneSinceIso("2026-12-03")).toBe("2026-11-03T00:00:00-03:00");
    expect(kanbanDoneSinceIso("2026-03-01", 30)).toBe(
      "2026-01-30T00:00:00-03:00",
    );
  });
});

describe("groupTasksForKanban", () => {
  it("agrupa nos 4 status e ordena cada coluna por urgência de prazo", () => {
    const tasks = [
      { id: "a", status: "todo" as const, dueDate: null, createdAt: "2026-11-01T00:00:00Z" },
      { id: "b", status: "todo" as const, dueDate: "2026-12-01", createdAt: "2026-11-01T00:00:00Z" },
      { id: "c", status: "doing" as const, dueDate: "2026-12-05", createdAt: "2026-11-01T00:00:00Z" },
      { id: "d", status: "done" as const, dueDate: "2026-11-20", createdAt: "2026-11-01T00:00:00Z" },
    ];
    const g = groupTasksForKanban(tasks, catalog);
    expect(g.todo?.map((t) => t.id)).toEqual(["b", "a"]);
    expect(g.doing?.map((t) => t.id)).toEqual(["c"]);
    expect(g.blocked).toEqual([]);
    expect(g.done?.map((t) => t.id)).toEqual(["d"]);
  });
});

describe("kanbanMoveErrorMessage", () => {
  it("diz o que falhou e repassa o motivo do servidor sem prefixo técnico", () => {
    expect(
      kanbanMoveErrorMessage(
        "Revisar contrato",
        "Concluída",
        "changeTaskStatusAction: permission denied for table tasks",
      ),
    ).toBe(
      "Não foi possível mover “Revisar contrato” para Concluída: permission denied for table tasks. A tarefa voltou para a coluna original.",
    );
  });

  it("mantém mensagem amigável que não tem prefixo", () => {
    expect(
      kanbanMoveErrorMessage("X", "Fazendo", "Tarefa não encontrada."),
    ).toBe(
      "Não foi possível mover “X” para Fazendo: Tarefa não encontrada. A tarefa voltou para a coluna original.",
    );
  });
});

describe("taskEditHref", () => {
  it("tarefa de entrega vai pela Frente; de área, pela rota de área (igual à lista)", () => {
    expect(
      taskEditHref({ id: "t1", operationId: "o1", frenteId: "f1", areaId: null }),
    ).toBe("/operations/o1/frentes/f1/tasks/t1/edit");
    expect(
      taskEditHref({ id: "t2", operationId: "o1", frenteId: null, areaId: "a1" }),
    ).toBe("/operations/o1/areas/t2/edit");
  });
});
