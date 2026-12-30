/**
 * @vitest-environment jsdom
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createElement, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FinancialPrivacyMoneyInput,
  FinancialPrivacyPercentInput,
} from "@/components/financial-privacy/FinancialPrivacyMoneyInput";
import {
  FinancialPrivacyProvider,
  useFinancialPrivacy,
} from "@/components/financial-privacy/FinancialPrivacyProvider";
import { FinancialPrivacyToggle } from "@/components/financial-privacy/FinancialPrivacyToggle";
import { FinancialValue } from "@/components/financial-privacy/FinancialValue";
import { MASK_MONEY_BRL } from "@/lib/financial-privacy/constants";
import { stringifyActivityJson } from "@/lib/financial-privacy/mask-financial-deep";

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

function renderUi(
  element: React.ReactElement,
  initialHidden = false,
): void {
  act(() => {
    root.render(
      createElement(
        FinancialPrivacyProvider,
        { initialHidden },
        element,
      ),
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

describe("FinancialPrivacyMoneyInput", () => {
  it("revela valor ao focar quando oculto", () => {
    function Demo() {
      const [n, setN] = useState<number | null>(8500);
      return createElement(FinancialPrivacyMoneyInput, {
        numericValue: n,
        onNumericValueChange: setN,
      });
    }
    renderUi(createElement(Demo), true);
    const input = container.querySelector(
      "input:not([type=hidden])",
    ) as HTMLInputElement;
    expect(input.value).toBe(MASK_MONEY_BRL);
    act(() => {
      input.focus();
    });
    expect(input.value).toContain("8.500");
  });

  it("envia valor numérico real no submit, nunca a máscara", () => {
    function Demo() {
      const [n, setN] = useState<number | null>(1234.5);
      return createElement(
        "form",
        { id: "f" },
        createElement(FinancialPrivacyMoneyInput, {
          name: "amount",
          numericValue: n,
          onNumericValueChange: setN,
        }),
      );
    }
    renderUi(createElement(Demo), true);
    const hidden = container.querySelector(
      'input[type="hidden"][name="amount"]',
    ) as HTMLInputElement;
    expect(hidden.value).toBe("1234.5");
    expect(hidden.value).not.toContain("•");
  });

  it("permanece mascarado quando disabled", () => {
    function Demo() {
      return createElement(FinancialPrivacyMoneyInput, {
        name: "amount",
        numericValue: 500,
        onNumericValueChange: () => undefined,
        disabled: true,
      });
    }
    renderUi(createElement(Demo), true);
    const input = container.querySelector(
      "input:not([type=hidden])",
    ) as HTMLInputElement;
    expect(input.value).toBe(MASK_MONEY_BRL);
    const hidden = container.querySelector(
      'input[type="hidden"]',
    ) as HTMLInputElement;
    expect(hidden.disabled).toBe(true);
  });
});

describe("FinancialPrivacyPercentInput", () => {
  it("6.5 não vira 65", () => {
    let last: number | null = -1;
    function Demo() {
      return createElement(FinancialPrivacyPercentInput, {
        numericValue: null,
        onNumericValueChange: (v) => {
          last = v;
        },
      });
    }
    renderUi(createElement(Demo));
    const input = container.querySelector(
      "input:not([type=hidden])",
    ) as HTMLInputElement;
    act(() => {
      input.focus();
      const proto = HTMLInputElement.prototype;
      const desc = Object.getOwnPropertyDescriptor(proto, "value");
      desc?.set?.call(input, "6.5");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(last).toBe(6.5);
  });

  it("blur sem edição preserva 12,125%", () => {
    function Demo() {
      const [n, setN] = useState<number | null>(12.125);
      return createElement(FinancialPrivacyPercentInput, {
        numericValue: n,
        onNumericValueChange: setN,
        maximumFractionDigits: 3,
      });
    }
    renderUi(createElement(Demo));
    const input = container.querySelector(
      "input:not([type=hidden])",
    ) as HTMLInputElement;
    act(() => {
      input.focus();
    });
    act(() => {
      input.blur();
    });
    expect(
      (container.querySelector("input:not([type=hidden])") as HTMLInputElement)
        .value,
    ).toBe("12,125");
  });

  it("vazio vira null no blur", () => {
    let last: number | null = 0;
    function Demo() {
      const [n, setN] = useState<number | null>(5);
      return createElement(FinancialPrivacyPercentInput, {
        numericValue: n,
        onNumericValueChange: (v) => {
          last = v;
          setN(v);
        },
      });
    }
    renderUi(createElement(Demo));
    const input = container.querySelector(
      "input:not([type=hidden])",
    ) as HTMLInputElement;
    act(() => {
      input.focus();
      input.value = "";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.blur();
    });
    expect(last).toBeNull();
  });
});

describe("histórico mascarado", () => {
  it("stringify cobre modo legível e técnico", () => {
    const payload = { commission_percent: 6, discount: { amount: 10 } };
    const hidden = stringifyActivityJson(payload, true);
    expect(hidden).toContain("••%");
    expect(hidden).not.toContain('"6"');
  });
});

describe("submit com texto inválido", () => {
  it("percentual inválido não envia hidden name", () => {
    function Demo() {
      const [n, setN] = useState<number | null>(12);
      return createElement(
        "form",
        { id: "pct-form" },
        createElement(FinancialPrivacyPercentInput, {
          name: "tax_rate_pct",
          numericValue: n,
          onNumericValueChange: setN,
        }),
      );
    }
    renderUi(createElement(Demo));
    const input = container.querySelector(
      "input:not([type=hidden])",
    ) as HTMLInputElement;
    act(() => {
      input.focus();
      const desc = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      );
      desc?.set?.call(input, "12abc");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(
      container.querySelector('input[type="hidden"][name="tax_rate_pct"]'),
    ).toBeNull();
    expect(
      container.getAttribute("data-financial-privacy-invalid") ??
        input.getAttribute("data-financial-privacy-invalid"),
    ).toBe("true");
  });

  it("moeda inválida marca erro e omite hidden", () => {
    function Demo() {
      const [n, setN] = useState<number | null>(100);
      return createElement(FinancialPrivacyMoneyInput, {
        name: "amount",
        numericValue: n,
        onNumericValueChange: setN,
      });
    }
    renderUi(createElement(Demo));
    const input = container.querySelector(
      "input:not([type=hidden])",
    ) as HTMLInputElement;
    act(() => {
      input.focus();
      const desc = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      );
      desc?.set?.call(input, "abc");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(
      container.querySelector('input[type="hidden"][name="amount"]'),
    ).toBeNull();
    expect(input.getAttribute("data-financial-privacy-invalid")).toBe("true");
  });
});

describe("BroadcastChannel sync", () => {
  it("persiste e notifica peers", async () => {
    const received: unknown[] = [];
    class MockBC {
      onmessage: ((ev: MessageEvent) => void) | null = null;
      postMessage(data: unknown): void {
        received.push(data);
      }
      close(): void {
        /* noop */
      }
    }
    vi.stubGlobal("BroadcastChannel", MockBC);
    let cookieJar = "";
    vi.stubGlobal("document", {
      get cookie() {
        return cookieJar;
      },
      set cookie(v: string) {
        cookieJar = v;
      },
    });
    const { persistFinancialHiddenPreference } = await import(
      "@/lib/financial-privacy/read-storage"
    );
    persistFinancialHiddenPreference(true);
    expect(received.length).toBe(1);
    vi.unstubAllGlobals();
  });
});