import { describe, expect, it } from "vitest";
import {
  menuKeyAction,
  shouldRestoreFocusAfterMenuDismiss,
} from "@/lib/tasks/status-line-menu-keyboard";

describe("shouldRestoreFocusAfterMenuDismiss", () => {
  it("não restaura foco em clique fora ou anchor oculto", () => {
    expect(shouldRestoreFocusAfterMenuDismiss("outside")).toBe(false);
    expect(shouldRestoreFocusAfterMenuDismiss("anchor-hidden")).toBe(false);
  });

  it("restaura foco com Esc e Tab", () => {
    expect(shouldRestoreFocusAfterMenuDismiss("escape")).toBe(true);
    expect(shouldRestoreFocusAfterMenuDismiss("tab")).toBe(true);
  });
});

describe("menuKeyAction (teclado)", () => {
  it("Esc e Tab fecham com restauração de foco", () => {
    expect(menuKeyAction("Escape", 0, 3)).toEqual({
      type: "dismiss",
      reason: "escape",
    });
    expect(menuKeyAction("Tab", 1, 3)).toEqual({
      type: "dismiss",
      reason: "tab",
    });
  });

  it("setas movem entre itens", () => {
    expect(menuKeyAction("ArrowDown", 0, 3)).toEqual({
      type: "move",
      index: 1,
    });
    expect(menuKeyAction("ArrowUp", 0, 3)).toEqual({
      type: "move",
      index: 0,
    });
    expect(menuKeyAction("ArrowUp", 2, 3)).toEqual({
      type: "move",
      index: 1,
    });
  });
});