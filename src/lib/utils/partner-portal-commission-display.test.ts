import { describe, expect, it } from "vitest";
import type { PartnerPortalCommissionRule } from "@/lib/db/queries/partner-portal";
import {
  partnerCommissionEndLabel,
  partnerCommissionRulePhase,
  pickPartnerCommissionDisplayRule,
} from "@/lib/utils/partner-portal-commission-display";

const base = (
  partial: Partial<PartnerPortalCommissionRule>,
): PartnerPortalCommissionRule => ({
  costId: "c1",
  label: "Comissão demo",
  mode: "percent",
  recurrence: "mensal",
  commissionPercent: 10,
  fixedMonthlyAmount: null,
  startedAt: "2026-01-01",
  endedAt: null,
  ...partial,
});

describe("pickPartnerCommissionDisplayRule", () => {
  it("mostra a regra vigente quando há outra encerrada", () => {
    const rules = [
      base({
        costId: "old",
        endedAt: "2026-06-01",
        commissionPercent: 6,
      }),
      base({
        costId: "new",
        startedAt: "2026-07-01",
        endedAt: null,
        commissionPercent: 10,
      }),
    ];
    const pick = pickPartnerCommissionDisplayRule(rules, "2027-03-05");
    expect(pick.kind).toBe("rule");
    if (pick.kind === "rule") expect(pick.rule.costId).toBe("new");
  });

  it("múltiplas vigentes → Mais de uma comissão", () => {
    const rules = [
      base({ costId: "a" }),
      base({ costId: "b", label: "B" }),
    ];
    expect(pickPartnerCommissionDisplayRule(rules, "2027-03-05").kind).toBe(
      "multiple",
    );
  });
});

describe("partnerCommissionEndLabel", () => {
  it("sem fim → Sem data final definida", () => {
    expect(partnerCommissionEndLabel(null)).toBe("Sem data final definida");
  });
});

describe("partnerCommissionRulePhase", () => {
  it("futura quando started_at após hoje", () => {
    expect(
      partnerCommissionRulePhase(
        base({ startedAt: "2027-06-01" }),
        "2027-03-05",
      ),
    ).toBe("future");
  });
});