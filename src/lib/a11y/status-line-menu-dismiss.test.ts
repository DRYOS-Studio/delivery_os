// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  focusStatusLineTrigger,
  shouldRestoreFocusOnMenuDismiss,
} from "@/lib/a11y/status-line-focus-policy";

beforeEach(() => {
  document.body.innerHTML = "";
});

describe("menu dismiss com portal (Esc / Tab)", () => {
  it("restaura ao trigger quando o item do menu está focado", () => {
    const container = document.createElement("div");
    container.setAttribute("data-status-line-control", "");
    const trigger = document.createElement("button");
    trigger.id = "status-trigger";
    container.append(trigger);
    const portal = document.createElement("div");
    const menuItem = document.createElement("button");
    menuItem.textContent = "A fazer";
    portal.append(menuItem);
    document.body.append(container, portal);
    menuItem.focus();

    const restore = shouldRestoreFocusOnMenuDismiss(
      "escape",
      menuItem,
      container,
      portal,
    );
    expect(restore).toBe(true);

    const focused = focusStatusLineTrigger(container, trigger, {
      preventScroll: true,
    });
    expect(focused).toBe(true);
    expect(document.activeElement?.id).toBe("status-trigger");
  });

  it("Tab com foco no portal deve restaurar, não deixar no body", () => {
    const container = document.createElement("div");
    const trigger = document.createElement("button");
    trigger.id = "tab-trigger";
    container.append(trigger);
    const portal = document.createElement("ul");
    const menuItem = document.createElement("button");
    portal.append(menuItem);
    document.body.append(container, portal);
    menuItem.focus();

    expect(
      shouldRestoreFocusOnMenuDismiss("tab", menuItem, container, portal),
    ).toBe(true);
    focusStatusLineTrigger(container, trigger);
    expect(document.activeElement).toBe(trigger);
  });

  it("não restaura se o usuário já focou outro campo da página", () => {
    const container = document.createElement("div");
    const portal = document.createElement("div");
    const external = document.createElement("input");
    document.body.append(container, portal, external);
    external.focus();

    expect(
      shouldRestoreFocusOnMenuDismiss("escape", external, container, portal),
    ).toBe(false);
  });
});