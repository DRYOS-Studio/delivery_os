import { beforeEach, describe, expect, it, vi } from "vitest";
import { isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { CrossFrenteTaskRow, TaskStatus } from "@/lib/db/queries/tasks";

// Pequeno harness de hooks: executa os handlers REAIS do componente, sem DOM.
const harness = vi.hoisted(() => ({
  states: [] as unknown[], cursor: 0, dirty: false,
  action: vi.fn(), refresh: vi.fn(),
}));
vi.mock("react", async (importOriginal) => {
  const react = await importOriginal<typeof import("react")>();
  return {
    ...react,
    useState: <T,>(initial: T) => {
      const slot = harness.cursor++;
      if (!(slot in harness.states)) harness.states[slot] = initial;
      return [harness.states[slot], (next: T | ((old: T) => T)) => {
        const old = harness.states[slot] as T;
        const value = typeof next === "function" ? (next as (old: T) => T)(old) : next;
        if (old !== value) { harness.states[slot] = value; harness.dirty = true; }
      }];
    },
  };
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: harness.refresh }),
  useSearchParams: () => new URLSearchParams("view=kanban"),
}));
vi.mock("@/lib/actions/tasks", () => ({ changeTaskStatusAction: harness.action }));
vi.mock("./TaskStatusCatalogContext", () => ({
  useTaskStatusCatalog: () => defaultTaskStatusCatalog(),
}));
import { defaultTaskStatusCatalog } from "@/lib/tasks/task-status-catalog";
import { TasksKanban } from "./TasksKanban";

function task(id: string, status: TaskStatus = "todo"): CrossFrenteTaskRow {
  return {
    id, status, title: id, taskKind: "general", design: null, operationId: "op", frenteId: "f", areaId: null, area: null,
    description: null, assignees: [], parentTaskId: null, startDate: null,
    dueDate: "2026-02-06", tags: null, quickWinId: null, slaIncidentId: null,
    sourceMeetingId: null, sourceMeetingTitle: null, createdAt: "2026-01-01", updatedAt: "2026-01-01",
    completedAt: null, frenteName: "Frente", operationName: "Operação", clientName: "Cliente fictício",
  };
}
function render(tasks: CrossFrenteTaskRow[], openTruncated = false, doneTruncated = false): ReactNode {
  let tree: ReactNode;
  do {
    harness.cursor = 0;
    harness.dirty = false;
    tree = TasksKanban({
      tasks,
      today: "2026-12-03",
      limit: 200,
      openTruncated,
      doneTruncated,
    });
  } while (harness.dirty);
  return tree;
}
type CardProps = { task: CrossFrenteTaskRow; busy: boolean; onMove: (to: TaskStatus) => void };
function cards(tree: ReactNode): CardProps[] {
  if (Array.isArray(tree)) return tree.flatMap(cards);
  if (!isValidElement<{ task?: CrossFrenteTaskRow; busy: boolean; onMove: (to: TaskStatus) => void; children?: ReactNode }>(tree)) return [];
  if (tree.props.task) return [{ task: tree.props.task, busy: tree.props.busy, onMove: tree.props.onMove }];
  return cards(tree.props.children);
}
function card(tree: ReactNode, id: string): CardProps {
  const found = cards(tree).find((c) => c.task.id === id);
  if (!found) throw new Error(`Cartão ausente: ${id}`);
  return found;
}
function deferred() {
  let resolve!: (value: { ok: true; data: { id: string } } | { ok: false; error: string }) => void;
  const promise = new Promise<Parameters<typeof resolve>[0]>((r) => { resolve = r; });
  return { promise, resolve };
}
async function settle() { await Promise.resolve(); await Promise.resolve(); }

describe("TasksKanban", () => {
  beforeEach(() => { harness.states = []; harness.cursor = 0; vi.clearAllMocks(); });

  it("corte global não inventa '+' nas três colunas abertas nem em 0", () => {
    const html = renderToStaticMarkup(render([task("a")], true));
    expect(html).toContain("primeiras 200 tarefas abertas");
    expect(html).not.toContain("+");
  });

  it("corte de concluídas tem '+' próprio e aviso específico", () => {
    const html = renderToStaticMarkup(render([task("done", "done")], false, true));
    expect(html).toContain("+");
    expect(html).toContain("primeiras 200 tarefas concluídas");
    expect(html).not.toContain("primeiras 200 tarefas abertas");
  });

  it.each([true, false])("preserva segunda tarefa pendente durante refresh da primeira; segunda ok=%s", async (secondOk) => {
    const first = deferred(); const second = deferred();
    harness.action.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const initial = [task("a"), task("b")];
    card(render(initial), "a").onMove("doing");
    card(render(initial), "b").onMove("blocked");
    expect(card(render(initial), "b")).toMatchObject({ busy: true, task: { status: "blocked" } });
    first.resolve({ ok: true, data: { id: "a" } }); await settle();
    expect(harness.refresh).toHaveBeenCalledOnce();
    const refreshed = [task("a", "doing"), task("b")];
    expect(card(render(refreshed), "b")).toMatchObject({ busy: true, task: { status: "blocked" } });
    second.resolve(secondOk ? { ok: true, data: { id: "b" } } : { ok: false, error: "Sem permissão." });
    await settle();
    expect(card(render(refreshed), "b")).toMatchObject({ busy: false, task: { status: secondOk ? "blocked" : "todo" } });
  });
});
