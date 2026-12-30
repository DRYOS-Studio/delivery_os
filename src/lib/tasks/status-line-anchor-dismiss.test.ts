import { describe, expect, it } from "vitest";
import { shouldRestoreFocusAfterMenuDismiss } from "@/lib/tasks/status-line-menu-keyboard";

describe("anchor-hidden dismiss", () => {
  it("não usa a política genérica de restaurar foco (tratado no controle)", () => {
    expect(shouldRestoreFocusAfterMenuDismiss("anchor-hidden")).toBe(false);
  });
});