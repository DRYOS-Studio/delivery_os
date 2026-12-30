/**
 * @vitest-environment jsdom
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createElement, useState } from "react";
import { useForm } from "react-hook-form";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClientCacForm } from "@/components/domain/ClientCacForm";
import { ClientContractForm } from "@/components/domain/ClientContractForm";
import { FinancialPrivacyProvider } from "@/components/financial-privacy/FinancialPrivacyProvider";
import { FinancialPrivacyMoneyInput } from "@/components/financial-privacy/FinancialPrivacyMoneyInput";
import {
  FINANCIAL_PRIVACY_SUBMIT_LOCK_ATTR,
  FINANCIAL_PRIVACY_SUBMIT_PENDING_ATTR,
  bindFinancialPrivacyFormHandleSubmit,
  financialPrivacySubmitLockFormProps,
  runFinancialPrivacySubmitWithPendingClear,
  withFinancialPrivacySubmitPendingClear,
} from "@/lib/financial-privacy/form-submit";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => createElement("a", { href }, children),
}));

const createClientAcquisitionCostAction = vi.fn();
const createClientContractAction = vi.fn();

vi.mock("@/lib/actions/client-acquisition-costs", () => ({
  createClientAcquisitionCostAction: (...a: unknown[]) =>
    createClientAcquisitionCostAction(...a),
  updateClientAcquisitionCostAction: vi.fn(),
}));

vi.mock("@/lib/actions/client-contracts", () => ({
  createClientContractAction: (...a: unknown[]) => createClientContractAction(...a),
  updateClientContractAction: vi.fn(),
}));

let container: HTMLDivElement;
let root: Root;

function renderUi(element: React.ReactElement): void {
  act(() => {
    root.render(
      createElement(FinancialPrivacyProvider, { initialHidden: false }, element),
    );
  });
}

function requestSubmit(form: HTMLFormElement): void {
  act(() => {
    form.requestSubmit();
  });
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  createClientAcquisitionCostAction.mockReset();
  createClientContractAction.mockReset();
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

describe("opt-in submit lock", () => {
  it("form sem lock não define pending no guard", () => {
    renderUi(createElement(FinancialPrivacyProvider, { initialHidden: false }, null));
    let submits = 0;
    const form = document.createElement("form");
    const input = document.createElement("input");
    input.setAttribute("data-financial-privacy-field", "true");
    input.setAttribute("data-financial-privacy-invalid", "false");
    form.appendChild(input);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      submits += 1;
    });
    document.body.appendChild(form);
    act(() => {
      form.requestSubmit();
      form.requestSubmit();
    });
    expect(submits).toBe(2);
    expect(form.getAttribute(FINANCIAL_PRIVACY_SUBMIT_PENDING_ATTR)).toBeNull();
    form.remove();
  });

  it("throw síncrono em work() ainda libera pending", async () => {
    const form = document.createElement("form");
    form.setAttribute(FINANCIAL_PRIVACY_SUBMIT_LOCK_ATTR, "true");
    document.body.appendChild(form);
    form.setAttribute(FINANCIAL_PRIVACY_SUBMIT_PENDING_ATTR, "true");
    await expect(
      withFinancialPrivacySubmitPendingClear(form, () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(form.getAttribute(FINANCIAL_PRIVACY_SUBMIT_PENDING_ATTR)).toBeNull();
    form.remove();
  });
});

function FormDataPatternDemo({
  onSubmit,
}: {
  onSubmit: () => void | Promise<void>;
}): React.JSX.Element {
  const [n, setN] = useState<number | null>(100);
  return createElement(
    "form",
    {
      ...financialPrivacySubmitLockFormProps(),
      onSubmit: (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = e.currentTarget;
        runFinancialPrivacySubmitWithPendingClear(form, () => onSubmit());
      },
    },
    createElement(FinancialPrivacyMoneyInput, {
      name: "amount",
      numericValue: n,
      onNumericValueChange: setN,
    }),
    createElement("button", { type: "submit" }, "Salvar"),
  );
}

function ReactHookFormPatternDemo({
  onSubmit,
}: {
  onSubmit: () => void | Promise<void>;
}): React.JSX.Element {
  const [n, setN] = useState<number | null>(50);
  const { handleSubmit } = useForm<{ amount: number }>();
  return createElement(
    "form",
    {
      ...financialPrivacySubmitLockFormProps(),
      onSubmit: bindFinancialPrivacyFormHandleSubmit(handleSubmit, () =>
        onSubmit(),
      ),
    },
    createElement(FinancialPrivacyMoneyInput, {
      name: "amount",
      numericValue: n,
      onNumericValueChange: setN,
    }),
    createElement("button", { type: "submit" }, "Salvar"),
  );
}

type PatternCase = {
  id: string;
  render: (onSubmit: () => void | Promise<void>) => React.ReactElement;
};

function buildPatterns(): PatternCase[] {
  return [
    {
      id: "formData-wrapper",
      render: (onSubmit) => createElement(FormDataPatternDemo, { onSubmit }),
    },
    {
      id: "react-hook-form",
      render: (onSubmit) => createElement(ReactHookFormPatternDemo, { onSubmit }),
    },
  ];
}

describe.each(buildPatterns())("padrão $id", ({ render }) => {
  it("erro do servidor -> corrigir -> segundo submit alcança a action", async () => {
    const action = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, error: "falhou" })
      .mockResolvedValueOnce({ ok: true });
    renderUi(render(() => action()));
    const form = container.querySelector("form") as HTMLFormElement;
    requestSubmit(form);
    await vi.waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    await vi.waitFor(() =>
      expect(form.getAttribute(FINANCIAL_PRIVACY_SUBMIT_PENDING_ATTR)).toBeNull(),
    );
    requestSubmit(form);
    await vi.waitFor(() => expect(action).toHaveBeenCalledTimes(2));
  });

  it("sucesso com form aberto -> segundo submit alcança a action", async () => {
    const action = vi.fn().mockResolvedValue({ ok: true });
    renderUi(render(() => action()));
    const form = container.querySelector("form") as HTMLFormElement;
    requestSubmit(form);
    await vi.waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    await vi.waitFor(() =>
      expect(form.getAttribute(FINANCIAL_PRIVACY_SUBMIT_PENDING_ATTR)).toBeNull(),
    );
    requestSubmit(form);
    await vi.waitFor(() => expect(action).toHaveBeenCalledTimes(2));
  });
});

describe("forms de domínio cobertos", () => {
  it("ClientCacForm: erro depois novo submit chama create de novo", async () => {
    createClientAcquisitionCostAction
      .mockResolvedValueOnce({ ok: false, error: "x" })
      .mockResolvedValueOnce({ ok: true });
    renderUi(
      createElement(ClientCacForm, {
        mode: "create",
        clientId: "client-1",
      }),
    );
    const form = container.querySelector("form") as HTMLFormElement;
    const descInput = container.querySelector(
      '[name="description"]',
    ) as HTMLInputElement;
    act(() => {
      descInput.value = "Campanha teste";
      descInput.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const amount = container.querySelector(
      'input[data-financial-privacy-field="true"]',
    ) as HTMLInputElement;
    act(() => {
      amount.focus();
      const desc = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      );
      desc?.set?.call(amount, "500");
      amount.dispatchEvent(new Event("input", { bubbles: true }));
    });
    requestSubmit(form);
    await vi.waitFor(() =>
      expect(createClientAcquisitionCostAction).toHaveBeenCalledTimes(1),
    );
    await vi.waitFor(() =>
      expect(form.getAttribute(FINANCIAL_PRIVACY_SUBMIT_PENDING_ATTR)).toBeNull(),
    );
    requestSubmit(form);
    await vi.waitFor(() =>
      expect(createClientAcquisitionCostAction).toHaveBeenCalledTimes(2),
    );
  });

  it("ClientContractForm: sucesso mantém fluxo e libera segundo submit", async () => {
    createClientContractAction.mockResolvedValue({ ok: false, error: "err" });
    renderUi(
      createElement(ClientContractForm, {
        mode: "create",
        clientId: "client-1",
        operationOptions: [],
      }),
    );
    const form = container.querySelector("form") as HTMLFormElement;
    const labelInput = container.querySelector(
      '[name="label"]',
    ) as HTMLInputElement;
    act(() => {
      labelInput.value = "Contrato teste";
      labelInput.dispatchEvent(new Event("input", { bubbles: true }));
    });
    requestSubmit(form);
    await vi.waitFor(() =>
      expect(createClientContractAction).toHaveBeenCalledTimes(1),
    );
    await vi.waitFor(() =>
      expect(form.getAttribute(FINANCIAL_PRIVACY_SUBMIT_PENDING_ATTR)).toBeNull(),
    );
    requestSubmit(form);
    await vi.waitFor(() =>
      expect(createClientContractAction).toHaveBeenCalledTimes(2),
    );
  });
});