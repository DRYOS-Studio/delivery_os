import { shouldRestoreFocusToStatusControl } from "@/lib/a11y/status-line-focus-policy";

/** Tempo com a linha estável no DOM antes de descartar o handoff de desmontagem. */
export const STATUS_LINE_HANDOFF_STABLE_MS = 2_500;

export type StatusLineUnmountHandoff = {
  armed: boolean;
  neighborRow: HTMLElement | null;
  row: HTMLElement | null;
  sectionRegion: HTMLElement | null;
};

export function createUnmountHandoff(input: {
  row: HTMLElement | null;
  neighborRow: HTMLElement | null;
}): StatusLineUnmountHandoff {
  return {
    armed: true,
    neighborRow: input.neighborRow,
    row: input.row,
    sectionRegion:
      input.row?.closest("[data-task-list-region]") instanceof HTMLElement
        ? (input.row.closest("[data-task-list-region]") as HTMLElement)
        : null,
  };
}

/** Na desmontagem: só repassa foco se ainda está no controle, menu portal ou body. */
export function shouldHandoffFocusOnUnmount(
  handoff: StatusLineUnmountHandoff | null,
  container: HTMLElement | null,
  menuRoot: HTMLElement | null,
  activeElement: Element | null = typeof document !== "undefined"
    ? document.activeElement
    : null,
): handoff is StatusLineUnmountHandoff {
  if (!handoff?.armed) return false;
  return shouldRestoreFocusToStatusControl(
    container,
    activeElement,
    menuRoot,
  );
}

export function discardUnmountHandoffIfUserLeft(
  handoff: StatusLineUnmountHandoff | null,
  container: HTMLElement | null,
  menuRoot: HTMLElement | null,
  activeElement: Element | null,
): void {
  if (!handoff?.armed) return;
  if (
    shouldRestoreFocusToStatusControl(container, activeElement, menuRoot)
  ) {
    return;
  }
  handoff.armed = false;
}