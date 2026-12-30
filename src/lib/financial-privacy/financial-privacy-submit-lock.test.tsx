/**
 * @vitest-environment jsdom
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createElement, useState } from "react";
import { useForm } from "react-hook-form";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClientCacForm } from "@/components/domain/ClientCacForm";
import { ClientChargesSection } from "@/components/domain/ClientChargesSection";
import { ClientContractForm } from "@/components/domain/ClientContractForm";
import { PublicClientRegistrationForm } from "@/components/domain/PublicClientRegistrationForm";
import { FinancialPrivacyProvider } from "@/components/financial-privacy/FinancialPrivacyProvider";
import { FinancialPrivacyMoneyInput } from "@/components/financial-privacy/FinancialPrivacyMoneyInput";
import type { ClientChargeRow } from "@/lib/db/queries/client-charges";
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
const markClientChargePaidAction = vi.fn();
const submitClientRegistrationAction = vi.fn();

vi.mock("@/lib/actions/client-acquisition-costs", () => ({
  createClientAcquisitionCostAction: (...a: unknown[]) =>
    createClientAcquisitionCostAction(...a),
  updateClientAcquisitionCostAction: vi.fn(),
}));

vi.mock("@/lib/actions/client-contracts", () => ({
  createClientContractAction: (...a: unknown[]) => createClientContractAction(...a),
  updateClientContractAction: vi.fn(),
}));

vi.mock("@/lib/actions/client-charges", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/actions/client-charges")>();
  return {
    ...actual,
    createClientChargeAction: vi.fn().mockResolvedValue({ ok: true }),
    markClientChargePaidAction: (...a: unknown[]) =>
      markClientChargePaidAction(...a),
    generateClientChargesAction: vi.fn(),
    undoClientChargePaymentAction: vi.fn(),
    cancelClientChargeAction: vi.fn(),
    deleteClientChargeAction: vi.fn(),
  };
});

vi.mock("@/lib/actions/client-registration", () => ({
  submitClientRegistrationAction: (...a: unknown[]) =>
    submitClientRegistrationAction(...a),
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

function clickButton(matcher: string): void {
  const btn = Array.from(container.querySelectorAll("button")).find((b) =>
    b.textContent?.includes(matcher),
  );
  act(() => {
    btn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

function setNamedValue(name: string, value: string): void {
  const el = container.querySelector(`[name="${name}"]`);
  if (!el) return;
  act(() => {
    if (el instanceof HTMLSelectElement) {
      el.value = value;
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return;
    }
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      const desc = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      );
      desc?.set?.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });
}

async function flushPromises(): Promise<void> {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

async function advancePfWizardToReview(): Promise<void> {
  clickButton("Pessoa física");
  await flushPromises();
  setNamedValue("full_name", "Cliente Teste");
  setNamedValue("profession", "Médico");
  setNamedValue("marital_status", "Solteiro(a)");
  setNamedValue("cpf", "529.982.247-25");
  setNamedValue("formal_email", "financeiro@example.com");
  clickButton("Continuar");
  await flushPromises();

  setNamedValue("address_zip", "01310-100");
  setNamedValue("address_street", "Av Paulista");
  setNamedValue("address_number", "1000");
  setNamedValue("address_district", "Bela Vista");
  setNamedValue("address_city", "São Paulo");
  setNamedValue("address_state", "SP");
  clickButton("Continuar");
  await flushPromises();

  setNamedValue("focal_point_name", "Focal");
  setNamedValue("focal_point_email", "focal@example.com");
  setNamedValue("focal_point_phone", "11999999999");
  clickButton("Continuar");
  await flushPromises();

  setNamedValue("financial_contact_name", "Financeiro");
  setNamedValue("financial_contact_email", "fin@example.com");
  setNamedValue("financial_contact_phone", "11888888888");
  clickButton("Continuar");
  await flushPromises();

  clickButton("Continuar");
  await flushPromises();
}

function makeOpenCharge(): ClientChargeRow {
  return {
    id: "charge-open",
    clientId: "client-1",
    clientContractId: null,
    operationId: null,
    chargeType: "avulsa",
    competence: "2026-01-01",
    dueDate: "2026-01-15",
    amount: 1000,
    discountKind: "none",
    discountInput: null,
    discountAmount: 0,
    netDue: 1000,
    status: "prevista",
    effectiveStatus: "prevista",
    openAmount: 1000,
    paidAt: null,
    paidAmount: null,
    paymentMethod: null,
    gatewayFee: null,
    netReceived: null,
    settledAt: null,
    notes: null,
    externalProvider: null,
    externalId: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  };
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  createClientAcquisitionCostAction.mockReset();
  createClientContractAction.mockReset();
  markClientChargePaidAction.mockReset();
  submitClientRegistrationAction.mockReset();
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

  it("form com lock e sem campo financeiro bloqueia segundo submit", async () => {
    let resolveSave: (() => void) | undefined;
    const action = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSave = () => resolve();
        }),
    );
    function LockedReviewForm(): React.JSX.Element {
      return createElement(
        "form",
        {
          ...financialPrivacySubmitLockFormProps(),
          onSubmit: (e: React.FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            const form = e.currentTarget;
            void runFinancialPrivacySubmitWithPendingClear(form, () => action());
          },
        },
        createElement("button", { type: "submit" }, "Enviar"),
      );
    }
    renderUi(createElement(LockedReviewForm));
    const form = container.querySelector("form") as HTMLFormElement;
    requestSubmit(form);
    await vi.waitFor(() =>
      expect(form.getAttribute(FINANCIAL_PRIVACY_SUBMIT_PENDING_ATTR)).toBe(
        "true",
      ),
    );
    requestSubmit(form);
    expect(action).toHaveBeenCalledTimes(1);
    act(() => {
      resolveSave?.();
    });
    await vi.waitFor(() =>
      expect(form.getAttribute(FINANCIAL_PRIVACY_SUBMIT_PENDING_ATTR)).toBeNull(),
    );
    requestSubmit(form);
    await vi.waitFor(() => expect(action).toHaveBeenCalledTimes(2));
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
    createClientContractAction.mockResolvedValue({ ok: true });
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

  it("ClientChargesSection pagamento: não dispara mark de novo enquanto save pendente", async () => {
    let resolvePay: (() => void) | undefined;
    markClientChargePaidAction.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePay = () => resolve({ ok: true });
        }),
    );
    renderUi(
      createElement(ClientChargesSection, {
        clientId: "client-1",
        charges: [makeOpenCharge()],
        contracts: [],
        registeredMrr: 0,
      }),
    );
    clickButton("Marcar paga");
    await flushPromises();
    const payForm = container.querySelector(
      "form[data-financial-privacy-submit-lock]",
    ) as HTMLFormElement;
    expect(payForm).toBeTruthy();
    requestSubmit(payForm);
    await vi.waitFor(() =>
      expect(markClientChargePaidAction).toHaveBeenCalledTimes(1),
    );
    await vi.waitFor(() =>
      expect(
        payForm.getAttribute(FINANCIAL_PRIVACY_SUBMIT_PENDING_ATTR),
      ).toBe("true"),
    );
    requestSubmit(payForm);
    expect(markClientChargePaidAction).toHaveBeenCalledTimes(1);
    act(() => {
      resolvePay?.();
    });
    await vi.waitFor(() =>
      expect(
        payForm.getAttribute(FINANCIAL_PRIVACY_SUBMIT_PENDING_ATTR),
      ).toBeNull(),
    );
  });

  it("PublicClientRegistrationForm revisão: submit pendente bloqueia duplicata", async () => {
    let resolveReg: (() => void) | undefined;
    submitClientRegistrationAction.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveReg = () => resolve({ ok: true });
        }),
    );
    renderUi(
      createElement(PublicClientRegistrationForm, {
        token: "tok",
        prefillPhone: "11999999999",
      }),
    );
    await advancePfWizardToReview();
    expect(container.textContent).toContain("Revise seus dados");
    const lgpd = container.querySelector(
      'input[name="lgpd_consent"]',
    ) as HTMLInputElement;
    act(() => {
      lgpd.click();
    });
    const form = container.querySelector("form") as HTMLFormElement;
    const submitBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.includes("Enviar cadastro"),
    ) as HTMLButtonElement;
    requestSubmit(form);
    await vi.waitFor(() => expect(submitBtn.disabled).toBe(true));
    await vi.waitFor(() =>
      expect(submitClientRegistrationAction).toHaveBeenCalledTimes(1),
    );
    await vi.waitFor(() =>
      expect(form.getAttribute(FINANCIAL_PRIVACY_SUBMIT_PENDING_ATTR)).toBe(
        "true",
      ),
    );
    requestSubmit(form);
    expect(submitClientRegistrationAction).toHaveBeenCalledTimes(1);
    act(() => {
      resolveReg?.();
    });
    await vi.waitFor(() =>
      expect(form.getAttribute(FINANCIAL_PRIVACY_SUBMIT_PENDING_ATTR)).toBeNull(),
    );
  });
});