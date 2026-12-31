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

const rule: PartnerPortalCommissionRule = {
  costId: "1",
  label: "Demo",
  mode: "percent",
  recurrence: "mensal",
  commissionPercent: 10,
  fixedMonthlyAmount: null,
  startedAt: "2026-01-01",
  endedAt: null,
};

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

describe("PartnerCommissionRuleLine com valores ocultos", () => {
  it("não exibe percentual legível no DOM", () => {
    act(() => {
      root.render(
        createElement(
          FinancialPrivacyProvider,
          { initialHidden: true },
          createElement(PartnerCommissionRuleLine, { rule, todayYmd: "2027-03-05" }),
        ),
      );
    });
    expect(container.textContent).toContain(MASK_FINANCIAL_PERCENT);
    expect(container.textContent).not.toMatch(/10\s*%/);
    expect(container.textContent).toContain("Sem data final definida");
  });
});