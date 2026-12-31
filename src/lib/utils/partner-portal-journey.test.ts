import { describe, expect, it } from "vitest";
import {
  comparePartnerPortalReferrals,
  partnerPortalJourneyLabel,
} from "@/lib/utils/partner-portal-journey";

describe("partnerPortalJourneyLabel", () => {
  it("agrupa status de início", () => {
    expect(partnerPortalJourneyLabel("em_cadastro")).toBe("Em início");
    expect(partnerPortalJourneyLabel("ativo")).toBe("Ativo");
  });
});

describe("comparePartnerPortalReferrals", () => {
  it("ordena ativo antes de pausado e depois por nome", () => {
    const list = [
      { clientName: "Zeta", journeyStatus: "pausado" as const },
      { clientName: "Alfa", journeyStatus: "ativo" as const },
      { clientName: "Beta", journeyStatus: "ativo" as const },
    ];
    list.sort(comparePartnerPortalReferrals);
    expect(list.map((x) => x.clientName)).toEqual(["Alfa", "Beta", "Zeta"]);
  });
});