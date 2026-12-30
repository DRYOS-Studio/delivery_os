export type MenuDismissReason = "outside" | "escape" | "anchor-hidden" | "tab";

export function shouldRestoreFocusAfterMenuDismiss(
  reason: MenuDismissReason,
): boolean {
  return reason === "escape" || reason === "tab";
}

export type MenuKeyAction =
  | { type: "dismiss"; reason: MenuDismissReason }
  | { type: "move"; index: number }
  | { type: "noop" };

/** Reduz teclas do menu para ações testáveis (setas, Esc, Tab). */
export function menuKeyAction(
  key: string,
  activeIndex: number,
  itemCount: number,
): MenuKeyAction {
  if (key === "Escape") return { type: "dismiss", reason: "escape" };
  if (key === "Tab") return { type: "dismiss", reason: "tab" };
  if (key !== "ArrowDown" && key !== "ArrowUp") return { type: "noop" };
  if (itemCount <= 0) return { type: "noop" };
  let index = activeIndex < 0 ? 0 : activeIndex;
  if (key === "ArrowDown") index = Math.min(index + 1, itemCount - 1);
  else index = Math.max(index - 1, 0);
  return { type: "move", index };
}