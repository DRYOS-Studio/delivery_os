import { describe, expect, it } from "vitest";
import {
  operationTaskOpenHref,
  operationTaskPanelCloseHref,
  operationVisaoPanelQuery,
  taskOpenHref,
  taskPanelCloseHref,
} from "@/lib/tasks/tasks-view";

const taskId = "dd000000-0000-4000-8000-000000000003";
describe("abertura de tarefa — painel com URL estável", () => {
  it("design abre painel em /tasks preservando filtros", () => {
    expect(taskOpenHref({ id: taskId }, "view=kanban&assignee=all")).toBe(
      `/tasks?view=kanban&assignee=all&task=${taskId}`,
    );
  });
  it("geral abre painel em /tasks preservando filtros", () => {
    expect(taskOpenHref({ id: taskId }, "view=kanban")).toBe(
      `/tasks?view=kanban&task=${taskId}`,
    );
  });
  it("fechar remove só o task", () => {
    expect(taskPanelCloseHref("view=kanban&task=x&filter=open")).toBe("/tasks?view=kanban&filter=open");
  });
});

describe("painel de tarefa na Operação", () => {
  const opId = "aa000000-0000-4000-8000-000000000001";
  const taskId = "dd000000-0000-4000-8000-000000000003";

  it("abre painel na visão geral", () => {
    const q = operationVisaoPanelQuery("visao");
    expect(operationTaskOpenHref(taskId, opId, q)).toBe(
      `/operations/${opId}?tab=visao&task=${taskId}`,
    );
  });

  it("fechar mantém tab=visao na operação", () => {
    expect(
      operationTaskPanelCloseHref(opId, `tab=visao&task=${taskId}`),
    ).toBe(`/operations/${opId}?tab=visao`);
  });
});
