// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { focusAfterStatusLineUnmount } from "@/lib/a11y/focus-neighbor";
import {
  createUnmountHandoff,
  discardUnmountHandoffIfUserLeft,
  shouldHandoffFocusOnUnmount,
} from "@/lib/a11y/status-line-unmount-handoff";

beforeEach(() => {
  document.body.innerHTML = "";
});

describe("remoção tardia da linha", () => {
  it("mantém handoff ativo após focar o controle local (simula pós-pending)", () => {
    const container = document.createElement("div");
    container.setAttribute("data-status-line-control", "");
    const btn = document.createElement("button");
    btn.id = "local-status";
    container.append(btn);
    const handoff = createUnmountHandoff({ row: null, neighborRow: null });
    btn.focus();

    expect(
      shouldHandoffFocusOnUnmount(
        handoff,
        container,
        null,
        btn,
      ),
    ).toBe(true);
    expect(handoff.armed).toBe(true);
  });

  it("descarta handoff quando o usuário foca outro campo", () => {
    const container = document.createElement("div");
    const external = document.createElement("input");
    document.body.append(container, external);
    const handoff = createUnmountHandoff({ row: null, neighborRow: null });

    discardUnmountHandoffIfUserLeft(handoff, container, null, external);
    expect(handoff.armed).toBe(false);
  });

  it("na desmontagem move o foco para a vizinha, não para o controle removido", () => {
    const section = document.createElement("section");
    section.setAttribute("data-task-list-region", "");
    const fallback = document.createElement("div");
    fallback.setAttribute("data-task-list-focus-fallback", "");
    fallback.tabIndex = -1;
    section.append(fallback);

    const ul = document.createElement("ul");
    ul.innerHTML = `
      <li>
        <div data-status-line-control><button type="button" id="gone-status">removido</button></div>
      </li>
      <li>
        <div data-status-line-control><button type="button" id="neighbor-status">vizinho</button></div>
        <a href="/tasks/b" class="font-medium">B</a>
      </li>
    `;
    section.append(ul);
    document.body.append(section);

    const row = ul.children[0] as HTMLElement;
    const neighbor = ul.children[1] as HTMLElement;
    const removedBtn = row.querySelector("button") as HTMLButtonElement;
    removedBtn.focus();

    const handoff = createUnmountHandoff({ row, neighborRow: neighbor });
    const container = removedBtn.closest(
      "[data-status-line-control]",
    ) as HTMLElement;
    expect(
      shouldHandoffFocusOnUnmount(handoff, container, null, removedBtn),
    ).toBe(true);

    const ok = focusAfterStatusLineUnmount(handoff);
    expect(ok).toBe(true);
    expect(document.activeElement?.id).toBe("neighbor-status");
  });

  it("com lista vazia na seção, fallback foca o wrapper da região", () => {
    const section = document.createElement("section");
    section.setAttribute("data-task-list-region", "");
    const fallback = document.createElement("div");
    fallback.setAttribute("data-task-list-focus-fallback", "");
    fallback.tabIndex = -1;
    fallback.id = "region-fallback";
    section.append(fallback);
    document.body.append(section);

    const handoff = createUnmountHandoff({ row: null, neighborRow: null });
    handoff.sectionRegion = section;

    const ok = focusAfterStatusLineUnmount(handoff);
    expect(ok).toBe(true);
    expect(document.activeElement?.id).toBe("region-fallback");
  });
});