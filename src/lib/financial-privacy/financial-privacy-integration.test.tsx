/**
 * @vitest-environment jsdom
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClientChargeForm } from "@/components/domain/ClientChargeForm";
import { ClientChargesSection } from "@/components/domain/ClientChargesSection";
import { PublicClientRegistrationForm } from "@/components/domain/PublicClientRegistrationForm";
import { FinancialPrivacyProvider } from "@/components/financial-privacy/FinancialPrivacyProvider";
import type { ClientChargeRow } from "@/lib/db/queries/client-charges";
import { FINANCIAL_PRIVACY_SUBMIT_PENDING_ATTR } from "@/lib/financial-privacy/form-submit";
import type { ClientCustomFieldDefinitionRow } from "@/lib/validators/client-custom-field";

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

const createClientChargeAction = vi.fn();
vi.mock("@/lib/actions/client-charges", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/actions/client-charges")>();
  return {
    ...actual,
    createClientChargeAction: (...args: unknown[]) =>
      createClientChargeAction(...args),
    updateClientChargeAction: vi.fn().mockResolvedValue({ ok: true }),
    generateClientChargesAction: vi.fn(),
    markClientChargePaidAction: vi.fn(),
    undoClientChargePaymentAction: vi.fn(),
    cancelClientChargeAction: vi.fn(),
    deleteClientChargeAction: vi.fn(),
  };
});

vi.mock("@/lib/actions/client-registration", () => ({
  submitClientRegistrationAction: vi.fn().mockResolvedValue({ ok: true }),
}));

const registrationCurrencyField: ClientCustomFieldDefinitionRow = {
  id: "def-budget",
  field_key: "budget",
  label: "Orçamento",
  field_type: "currency",
  options: null,
  sort_order: 0,
  is_required: false,
  visible_to_members: true,
  show_in_registration: true,
  archived_at: null,
};

let container: HTMLDivElement;
let root: Root;

function renderUi(element: React.ReactElement): void {
  act(() => {
    root.render(
      createElement(FinancialPrivacyProvider, { initialHidden: false }, element),
    );
  });
}

function clickButton(matcher: RegExp | string): void {
  const buttons = Array.from(container.querySelectorAll("button"));
  const btn = buttons.find((b) =>
    typeof matcher === "string"
      ? b.textContent?.includes(matcher)
      : matcher.test(b.textContent ?? ""),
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

function fillCreateChargeForm(amount: string): void {
  setNamedValue("competence", "2026-01-01");
  setNamedValue("due_date", "2026-01-15");
  const moneyInput = container.querySelector(
    'input[data-financial-privacy-field="true"]',
  ) as HTMLInputElement;
  setInputValue(moneyInput, amount);
}

function setInputValue(input: HTMLInputElement, value: string): void {
  const desc = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  );
  act(() => {
    input.focus();
    desc?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function advancePfWizardToCustomStep(): Promise<void> {
  clickButton("Pessoa física");
  await flushPromises();
  setNamedValue("full_name", "Cliente Teste");
  setNamedValue("profession", "Médico");
  setNamedValue("marital_status", "Solteiro(a)");
  setNamedValue("cpf", "154.778.507-10");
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

function makeCharge(overrides: Partial<ClientChargeRow> = {}): ClientChargeRow {
  return {
    id: "charge-1",
    clientId: "client-1",
    clientContractId: null,
    operationId: null,
    chargeType: "avulsa",
    competence: "2026-01-01",
    dueDate: "2026-01-15",
    amount: 1000,
    discountKind: "percent",
    discountInput: 10,
    discountAmount: 100,
    netDue: 900,
    status: "prevista",
    effectiveStatus: "prevista",
    openAmount: 900,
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
    ...overrides,
  };
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  createClientChargeAction.mockReset();
  createClientChargeAction.mockResolvedValue({ ok: true, data: { id: "new" } });
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

describe("PublicClientRegistrationForm", () => {
  it("12 → 12abc no campo custom: Continuar permanece na etapa custom", async () => {
    renderUi(
      createElement(PublicClientRegistrationForm, {
        token: "tok-test",
        prefillPhone: "11999999999",
        registrationCustomFields: [registrationCurrencyField],
      }),
    );
    await advancePfWizardToCustomStep();
    expect(container.textContent).toContain("Informações adicionais");

    const input = container.querySelector(
      "input:not([type=hidden])",
    ) as HTMLInputElement;
    setInputValue(input, "12");
    setInputValue(input, "12abc");
    clickButton("Continuar");

    expect(container.textContent).toContain("Informações adicionais");
    expect(container.textContent).not.toContain("Revisão");
    expect(input.getAttribute("data-financial-privacy-invalid")).toBe("true");
  });
});

describe("ClientChargesSection", () => {
  it("limpa valor ao salvar e ao reabrir formulário de criação", async () => {
    renderUi(
      createElement(ClientChargesSection, {
        clientId: "client-1",
        charges: [],
        contracts: [],
        registeredMrr: 0,
      }),
    );
    clickButton("Lançar cobrança avulsa");
    fillCreateChargeForm("1500");

    const form = container.querySelector("form") as HTMLFormElement;
    act(() => {
      form.requestSubmit();
    });
    await vi.waitFor(() => {
      expect(createClientChargeAction).toHaveBeenCalled();
    });
    await vi.waitFor(() => {
      expect(container.textContent).toContain("Lançar cobrança avulsa");
    });

    clickButton("Lançar cobrança avulsa");
    await vi.waitFor(() => {
      const reopened = container.querySelector(
        'input[data-financial-privacy-field="true"]',
      ) as HTMLInputElement;
      expect(reopened.value).toBe("");
      expect(reopened.value).not.toContain("1.500");
    });
  });
});

describe("ClientChargeForm", () => {
  it("troca tipo de desconto com valor bruto vazio", () => {
    renderUi(
      createElement(ClientChargeForm, {
        clientId: "client-1",
        charge: makeCharge({ discountKind: "none", discountInput: null }),
        operationOptions: [],
      }),
    );
    const amountInput = container.querySelector(
      "#amount",
    ) as HTMLInputElement;
    setInputValue(amountInput, "");

    const kindSelect = container.querySelector(
      "#discount_kind",
    ) as HTMLSelectElement;
    act(() => {
      kindSelect.value = "percent";
      kindSelect.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(kindSelect.value).toBe("percent");
  });

  it("não troca tipo de desconto com texto percentual inválido", () => {
    renderUi(
      createElement(ClientChargeForm, {
        clientId: "client-1",
        charge: makeCharge(),
        operationOptions: [],
      }),
    );
    const discountInput = container.querySelector(
      "#discount_input",
    ) as HTMLInputElement;
    setInputValue(discountInput, "12abc");

    const kindSelect = container.querySelector(
      "#discount_kind",
    ) as HTMLSelectElement;
    act(() => {
      kindSelect.value = "fixed";
      kindSelect.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(kindSelect.value).toBe("percent");
  });
});

describe("submit pendente", () => {
  it("bloqueia segundo submit enquanto save está em andamento", async () => {
    let resolveSave: (() => void) | undefined;
    createClientChargeAction.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSave = () => resolve({ ok: true, data: { id: "x" } });
        }),
    );

    renderUi(
      createElement(ClientChargesSection, {
        clientId: "client-1",
        charges: [],
        contracts: [],
        registeredMrr: 0,
      }),
    );
    clickButton("Lançar cobrança avulsa");
    fillCreateChargeForm("100");
    const form = container.querySelector("form") as HTMLFormElement;
    act(() => {
      form.requestSubmit();
    });
    await vi.waitFor(() => {
      expect(form.getAttribute(FINANCIAL_PRIVACY_SUBMIT_PENDING_ATTR)).toBe(
        "true",
      );
    });
    act(() => {
      form.requestSubmit();
    });
    expect(createClientChargeAction).toHaveBeenCalledTimes(1);
    act(() => {
      resolveSave?.();
    });
    await vi.waitFor(() => {
      expect(
        form.getAttribute(FINANCIAL_PRIVACY_SUBMIT_PENDING_ATTR),
      ).toBeNull();
    });
  });
});