import { describe, expect, it } from "vitest";
import { taskOpenHref, taskPanelCloseHref } from "@/lib/tasks/tasks-view";

const base = { id: "dd000000-0000-4000-8000-000000000003", operationId: "op", frenteId: "f", areaId: null };
describe("abertura de tarefa — painel com URL estável", () => {
  it("design abre painel em /tasks preservando filtros", () => {
    expect(taskOpenHref({ ...base, taskKind: "design" }, "view=kanban&assignee=all")).toBe(`/tasks?view=kanban&assignee=all&task=${base.id}`);
  });
  it("geral mantém o fluxo atual de edição", () => {
    expect(taskOpenHref({ ...base, taskKind: "general" }, "view=kanban")).toBe("/operations/op/frentes/f/tasks/dd000000-0000-4000-8000-000000000003/edit");
  });
  it("fechar remove só o task", () => {
    expect(taskPanelCloseHref("view=kanban&task=x&filter=open")).toBe("/tasks?view=kanban&filter=open");
  });
});
