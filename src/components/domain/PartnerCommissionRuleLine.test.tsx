/**
 * @vitest-environment jsdom
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PartnerCommissionRuleLine } from "@/components/domain/PartnerCommissionRuleLine";
import { FinancialPrivacyProvider } from "@/components/financial-privacy/FinancialPrivacyProvider";
import { MASK_FINANCIAL_PERCENT } from "@/lib/financial-privacy/constants";
import type { PartnerPortalCommissionRule } from "@/lib/db/queries/partner-portal";

let container: HTMLDivElement;
let root: Root;

const percentRule = (
  partial: Partial<PartnerPortalCommissionRule> = {},
): PartnerPortalCommissionRule => ({
  costId: "1",
  label: "Demo",
  mode: "percent",
  recurrence: "mensal",
  commissionPercent: 10,
  fixedMonthlyAmount: null,
  startedAt: "2026-01-01",
  endedAt: null,
  ...partial,
});

const fixedRule = (
  partial: Partial<PartnerPortalCommissionRule> = {},
): PartnerPortalCommissionRule => ({
  costId: "2",
  label: "Fixa",
  mode: "fixed_monthly",
  recurrence: "mensal",
  commissionPercent: null,
  fixedMonthlyAmount: 500,
  startedAt: "2026-01-01",
  endedAt: null,
  ...partial,
});

function renderLine(
  rule: PartnerPortalCommissionRule,
  initialHidden: boolean,
  todayYmd = "2027-03-05",
): void {
  act(() => {
    root.render(
      createElement(
        FinancialPrivacyProvider,
        { initialHidden },
        createElement(PartnerCommissionRuleLine, { rule, todayYmd }),
      ),
    );
  });
}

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

describe("PartnerCommissionRuleLine — percentual", () => {
  it("sem endedAt: texto visível exato (10%)", () => {
    renderLine(percentRule(), false);
    expect(container.textContent).toBe("10% · Sem data final definida");
  });

  it("7,5% sem arredondar", () => {
    renderLine(percentRule({ commissionPercent: 7.5 }), false);
    expect(container.textContent).toBe("7,5% · Sem data final definida");
  });

  it("0,4% sem arredondar para zero", () => {
    renderLine(percentRule({ commissionPercent: 0.4 }), false);
    expect(container.textContent).toBe("0,4% · Sem data final definida");
  });

  it("sem endedAt: texto oculto exato", () => {
    renderLine(percentRule(), true);
    expect(container.textContent).toBe(
      `${MASK_FINANCIAL_PERCENT} · Sem data final definida`,
    );
  });

  it("com endedAt: Comissão até MM/AAAA", () => {
    renderLine(percentRule({ endedAt: "2027-06-15" }), false);
    expect(container.textContent).toBe("10% · Comissão até 06/2027");
  });
});

describe("PartnerCommissionRuleLine — fixa mensal", () => {
  it("vigente sem fim", () => {
    renderLine(fixedRule(), false);
    expect(container.textContent).toBe(
      "Comissão fixa mensal: R$ 500,00/mês · Sem data final definida",
    );
  });

  it("vigente com fim", () => {
    renderLine(fixedRule({ endedAt: "2027-08-01" }), false);
    expect(container.textContent).toBe(
      "Comissão fixa mensal: R$ 500,00/mês · Comissão até 08/2027",
    );
  });

  it("encerrada", () => {
    renderLine(
      fixedRule({ endedAt: "2026-12-01", startedAt: "2026-01-01" }),
      false,
      "2027-03-05",
    );
    expect(container.textContent).toBe(
      "Comissão fixa mensal encerrada em 12/2026",
    );
  });

  it("futura", () => {
    renderLine(
      fixedRule({ startedAt: "2027-06-01", endedAt: null }),
      false,
      "2027-03-05",
    );
    expect(container.textContent).toBe(
      "Comissão fixa mensal a partir de 06/2027",
    );
  });
});