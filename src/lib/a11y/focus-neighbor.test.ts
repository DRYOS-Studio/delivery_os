// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  findAdjacentTaskListRow,
  findFocusTargetInTaskRow,
  focusReasonableListNeighbor,
  focusTaskListRegionFallback,
  isExcludedTaskListFocusTarget,
  isTaskListSectionRow,
} from "@/lib/a11y/focus-neighbor";
import { shouldRestoreFocusToStatusControl } from "@/lib/a11y/status-line-focus-policy";

beforeEach(() => {
  document.body.innerHTML = "";
});

describe("shouldRestoreFocusToStatusControl", () => {
  it("restaura quando o foco está no body", () => {
    document.body.focus();
    const container = document.createElement("div");
    expect(shouldRestoreFocusToStatusControl(container, document.body)).toBe(
      true,
    );
  });

  it("restaura quando o foco ainda está no controle", () => {
    const container = document.createElement("div");
    const btn = document.createElement("button");
    container.append(btn);
    document.body.append(container);
    btn.focus();
    expect(shouldRestoreFocusToStatusControl(container, btn)).toBe(true);
  });

  it("trata menu em portal como parte do controle", () => {
    const container = document.createElement("div");
    const trigger = document.createElement("button");
    container.append(trigger);
    const portal = document.createElement("div");
    const item = document.createElement("button");
    portal.append(item);
    document.body.append(container, portal);
    item.focus();
    expect(shouldRestoreFocusToStatusControl(container, item, portal)).toBe(
      true,
    );
    expect(shouldRestoreFocusToStatusControl(container, item, null)).toBe(
      false,
    );
  });

  it("não restaura se o usuário focou outro campo", () => {
    const container = document.createElement("div");
    const other = document.createElement("input");
    document.body.append(container, other);
    other.focus();
    expect(shouldRestoreFocusToStatusControl(container, other)).toBe(false);
  });
});

describe("findAdjacentTaskListRow", () => {
  it("pula cabeçalho de seção e não foca expandir subtarefas", () => {
    const ul = document.createElement("ul");
    ul.innerHTML = `
      <li class="px-4 py-2 bg-surface/60 border-b font-mono uppercase">Hoje (1)</li>
      <li class="flex items-start gap-1">
        <button type="button" aria-label="Expandir subtarefas">+</button>
        <div class="flex-1 min-w-0">
          <p class="flex items-start gap-3">
            <div data-status-line-control><button type="button">status-a</button></div>
            <a href="/tasks/a" class="font-medium">Tarefa A</a>
          </p>
        </div>
      </li>
      <li class="flex items-start gap-1">
        <span class="w-5"></span>
        <div class="flex-1 min-w-0">
          <p class="flex items-start gap-3">
            <div data-status-line-control><button type="button">status-b</button></div>
            <a href="/tasks/b" class="font-medium">Tarefa B</a>
          </p>
        </div>
      </li>
    `;
    document.body.append(ul);
    const firstTask = ul.children[1] as HTMLElement;
    const adjacent = findAdjacentTaskListRow(firstTask);
    expect(adjacent).toBe(ul.children[2]);
    const target = findFocusTargetInTaskRow(adjacent as HTMLElement);
    expect(target?.textContent).toBe("status-b");
    expect(isExcludedTaskListFocusTarget(target as Element)).toBe(false);
    const expandBtn = firstTask.querySelector("button") as HTMLElement;
    expect(isExcludedTaskListFocusTarget(expandBtn)).toBe(true);
    expect(isTaskListSectionRow(ul.children[0] as HTMLElement)).toBe(true);
  });

  it("focusReasonableListNeighbor usa vizinho capturado", () => {
    const ul = document.createElement("ul");
    ul.innerHTML = `
      <li>
        <div data-status-line-control><button type="button" id="neighbor-status">vizinho</button></div>
        <a href="/tasks/x" class="font-medium">Tarefa X</a>
      </li>
    `;
    document.body.append(ul);
    const neighbor = ul.firstElementChild as HTMLElement;
    const removed = document.createElement("li");
    document.body.append(removed);
    removed.focus = () => {};
    const ok = focusReasonableListNeighbor(removed, neighbor, null);
    expect(ok).toBe(true);
    expect(document.activeElement?.id).toBe("neighbor-status");
  });

  it("fallback foca wrapper da seção, não outra lista da página", () => {
    const section = document.createElement("section");
    section.setAttribute("data-task-list-region", "");
    const wrap = document.createElement("div");
    wrap.setAttribute("data-task-list-focus-fallback", "");
    wrap.tabIndex = -1;
    wrap.id = "section-wrap";
    section.append(wrap);
  const foreign = document.createElement("div");
    foreign.setAttribute("data-status-line-control", "");
    const foreignBtn = document.createElement("button");
    foreignBtn.id = "foreign";
    foreign.append(foreignBtn);
    document.body.append(section, foreign);
    const ok = focusTaskListRegionFallback(section);
    expect(ok).toBe(true);
    expect(document.activeElement?.id).toBe("section-wrap");
  });
});