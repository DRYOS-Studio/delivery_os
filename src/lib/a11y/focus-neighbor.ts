/** Foca o primeiro botão habilitado dentro de `root`. */
export function focusEnabledButtonIn(
  root: HTMLElement | null,
  focusOptions?: FocusOptions,
): boolean {
  if (!root?.isConnected) return false;
  const btn = root.querySelector<HTMLButtonElement>("button:not([disabled])");
  if (!btn) return false;
  btn.focus(focusOptions);
  return true;
}

export function isExcludedTaskListFocusTarget(el: Element): boolean {
  if (!(el instanceof HTMLElement)) return true;
  const label = el.getAttribute("aria-label");
  if (
    label &&
    (label.includes("Expandir subtarefas") ||
      label.includes("Recolher subtarefas"))
  ) {
    return true;
  }
  if (el.matches("[data-task-list-focus-fallback]")) return false;
  if (el.matches("h1,h2,h3,h4,[role='heading']")) return true;
  return false;
}

/** `li` de cabeçalho de seção ou acordeão — não é linha de tarefa. */
export function isTaskListSectionRow(li: HTMLElement): boolean {
  if (!li.matches("li")) return false;
  if (li.classList.contains("bg-surface/60") && !li.querySelector("a[href]")) {
    return true;
  }
  const toggle = li.querySelector("button[aria-expanded]");
  if (toggle && !li.querySelector("[data-status-line-control]")) {
    const label = toggle.textContent ?? "";
    if (label.includes("Aguardando cliente")) return true;
  }
  return false;
}

export function isTaskListTaskRow(li: HTMLElement): boolean {
  if (!li.matches("li")) return false;
  if (isTaskListSectionRow(li)) return false;
  return !!li.querySelector("a[href]");
}

/** Próxima/anterior linha de tarefa na mesma lista. */
export function findAdjacentTaskListRow(fromRow: HTMLElement | null): HTMLElement | null {
  if (!fromRow?.isConnected) return null;
  const row = fromRow.closest("li") ?? fromRow;
  if (!(row instanceof HTMLElement)) return null;

  function walk(start: HTMLElement, direction: "next" | "prev"): HTMLElement | null {
    let el: Element | null = start;
    for (let i = 0; i < 40; i++) {
      el =
        direction === "next"
          ? el.nextElementSibling
          : el.previousElementSibling;
      if (!(el instanceof HTMLElement)) break;
      if (isTaskListTaskRow(el)) return el;
    }
    return null;
  }

  return walk(row, "next") ?? walk(row, "prev");
}

export function findFocusTargetInTaskRow(row: HTMLElement): HTMLElement | null {
  const statusRoot = row.querySelector("[data-status-line-control]");
  if (statusRoot) {
    const btn = statusRoot.querySelector<HTMLElement>(
      "button:not([disabled])",
    );
    if (btn && !isExcludedTaskListFocusTarget(btn)) return btn;
  }
  const link = row.querySelector<HTMLElement>(
    ".flex-1 a[href], .min-w-0 a[href], a[href].font-medium",
  );
  if (link && !isExcludedTaskListFocusTarget(link)) return link;
  return null;
}

export function focusTaskListRegionFallback(
  sectionRegion: HTMLElement | null,
  focusOptions?: FocusOptions,
): boolean {
  if (!sectionRegion?.isConnected) return false;
  const target = sectionRegion.querySelector<HTMLElement>(
    "[data-task-list-focus-fallback]",
  );
  if (!target) return false;
  target.focus(focusOptions);
  return true;
}

/**
 * Quando a seção fica sem vizinho: alvo estável da própria região (lista vazia).
 */
export function focusPageStatusFallback(
  fromRow: HTMLElement | null,
  _ownControl: HTMLElement | null,
  sectionRegion: HTMLElement | null = null,
  focusOptions?: FocusOptions,
): boolean {
  const section =
    sectionRegion ??
    (fromRow?.closest("[data-task-list-region]") instanceof HTMLElement
      ? (fromRow.closest("[data-task-list-region]") as HTMLElement)
      : null);
  return focusTaskListRegionFallback(section, focusOptions);
}

/**
 * Quando o controle some (ex.: tarefa concluída e linha removida), move o foco
 * para status ou link da tarefa vizinha previamente capturada ou adjacente.
 */
export function focusReasonableListNeighbor(
  row: HTMLElement | null,
  prefetchedNeighbor: HTMLElement | null = null,
  sectionRegion: HTMLElement | null = null,
  focusOptions?: FocusOptions,
): boolean {
  const neighbor =
    prefetchedNeighbor?.isConnected === true
      ? prefetchedNeighbor
      : findAdjacentTaskListRow(row);
  if (neighbor) {
    const target = findFocusTargetInTaskRow(neighbor);
    if (target) {
      target.focus(focusOptions);
      return true;
    }
  }
  return focusPageStatusFallback(row, null, sectionRegion, focusOptions);
}

/** Repasse de foco na desmontagem: vizinha ou fallback da seção, nunca o controle que sai. */
export function focusAfterStatusLineUnmount(
  handoff: {
    neighborRow: HTMLElement | null;
    row: HTMLElement | null;
    sectionRegion: HTMLElement | null;
  },
  focusOptions?: FocusOptions,
): boolean {
  if (
    focusReasonableListNeighbor(
      handoff.row,
      handoff.neighborRow,
      handoff.sectionRegion,
      focusOptions,
    )
  ) {
    return true;
  }
  return focusTaskListRegionFallback(handoff.sectionRegion, focusOptions);
}