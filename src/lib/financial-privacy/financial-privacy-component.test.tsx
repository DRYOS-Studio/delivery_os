/**
 * @vitest-environment jsdom
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createElement, useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FinancialPrivacyMoneyInput } from "@/components/financial-privacy/FinancialPrivacyMoneyInput";
import {
  FinancialPrivacyProvider,
  useFinancialPrivacy,
} from "@/components/financial-privacy/FinancialPrivacyProvider";
import { FinancialPrivacyToggle } from "@/components/financial-privacy/FinancialPrivacyToggle";
import { FinancialValue } from "@/components/financial-privacy/FinancialValue";
import { MASK_MONEY_BRL } from "@/lib/financial-privacy/constants";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

function renderUi(element: React.ReactElement, initialHidden = false): void {
  act(() => {
    root.render(
      createElement(FinancialPrivacyProvider, {
        initialHidden,
        children: element,
      }),
    );
  });
}

describe("FinancialValue toggle imediato", () => {
  it("mascara moeda ao ocultar sem recarregar", () => {
    function Demo() {
      const { toggle } = useFinancialPrivacy();
      return createElement(
        "div",
        null,
        createElement("button", { type: "button", onClick: toggle, id: "t" }),
        createElement(FinancialValue, { kind: "currency", value: 42_000 }),
      );
    }
    renderUi(createElement(Demo));
    expect(container.textContent).toContain("42.000");
    act(() => {
      container.querySelector("#t")?.dispatchEvent(
        new MouseEvent("click", { bubbles: true }),
      );
    });
    expect(container.textContent).toContain(MASK_MONEY_BRL);
  });
});

describe("FinancialPrivacyToggle a11y", () => {
  it("expõe aria-pressed e rótulo", () => {
    renderUi(createElement(FinancialPrivacyToggle));
    const btn = container.querySelector("button");
    expect(btn?.getAttribute("aria-label")).toBe("Esconder valores");
    expect(btn?.getAttribute("aria-pressed")).toBe("false");
    act(() => {
      btn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    const next = container.querySelector("button");
    expect(next?.getAttribute("aria-label")).toBe("Mostrar valores");
    expect(next?.getAttribute("aria-pressed")).toBe("true");
  });
});

describe("FinancialPrivacyMoneyInput foco", () => {
  it("revela valor ao focar quando oculto", () => {
    function Demo() {
      const [n, setN] = useState<number | null>(8500);
      return createElement(FinancialPrivacyMoneyInput, {
        numericValue: n,
        onNumericValueChange: setN,
      });
    }
    renderUi(createElement(Demo), true);
    const input = container.querySelector("input:not([type=hidden])");
    expect((input as HTMLInputElement).value).toBe(MASK_MONEY_BRL);
    act(() => {
      (input as HTMLInputElement | null)?.focus();
    });
    expect((input as HTMLInputElement).value).toContain("8.500");
  });
});