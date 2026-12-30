import {
  focusEnabledButtonIn,
  focusReasonableListNeighbor,
} from "@/lib/a11y/focus-neighbor";
import {
  focusStatusLineTrigger,
  shouldRestoreFocusToStatusControl,
} from "@/lib/a11y/status-line-focus-policy";

export function tryRestoreStatusLineFocus(input: {
  container: HTMLElement | null;
  menuRoot: HTMLElement | null;
  trigger: HTMLElement | null;
  row: HTMLElement | null;
  neighborRow: HTMLElement | null;
  activeElement?: Element | null;
}): boolean {
  const active =
    input.activeElement ??
    (typeof document !== "undefined" ? document.activeElement : null);
  if (
    !shouldRestoreFocusToStatusControl(
      input.container,
      active,
      input.menuRoot,
    )
  ) {
    return false;
  }
  const opts: FocusOptions = { preventScroll: true };
  if (focusEnabledButtonIn(input.container, opts)) return true;
  if (
    focusReasonableListNeighbor(
      input.row,
      input.neighborRow,
      input.container,
      opts,
    )
  ) {
    return true;
  }
  return focusStatusLineTrigger(input.container, input.trigger, opts);
}