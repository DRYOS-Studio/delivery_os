import type { MenuDismissReason } from "@/lib/tasks/status-line-menu-keyboard";
import { shouldRestoreFocusAfterMenuDismiss } from "@/lib/tasks/status-line-menu-keyboard";
import { focusEnabledButtonIn } from "@/lib/a11y/focus-neighbor";

/**
 * Restaura foco só se estiver perdido (body), no contêiner ou no menu em portal.
 */
export function shouldRestoreFocusToStatusControl(
  container: HTMLElement | null,
  activeElement: Element | null,
  menuRoot: HTMLElement | null = null,
): boolean {
  if (!activeElement || activeElement === document.body) return true;
  if (container?.contains(activeElement)) return true;
  if (menuRoot?.contains(activeElement)) return true;
  return false;
}

/** Decide restauração antes de desmontar o menu (Esc/Tab). */
export function shouldRestoreFocusOnMenuDismiss(
  reason: MenuDismissReason,
  activeElement: Element | null,
  container: HTMLElement | null,
  menuRoot: HTMLElement | null,
): boolean {
  if (!shouldRestoreFocusAfterMenuDismiss(reason)) return false;
  return shouldRestoreFocusToStatusControl(
    container,
    activeElement,
    menuRoot,
  );
}

export function focusStatusLineTrigger(
  container: HTMLElement | null,
  trigger: HTMLElement | null,
  focusOptions?: FocusOptions,
): boolean {
  if (focusEnabledButtonIn(container, focusOptions)) return true;
  if (trigger?.isConnected) {
    trigger.focus(focusOptions);
    return true;
  }
  return false;
}