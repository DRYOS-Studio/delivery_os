import { describe, expect, it } from "vitest";
import {
  adminFinanceMainTabHref,
  adminFinancePagarViewHref,
  resolveAdminFinanceNavigation,
} from "@/lib/utils/admin-finance-navigation";

describe("resolveAdminFinanceNavigation", () => {
  const defaultYm = "2026-12";

  it("sem parâmetro abre Visão geral", () => {
    const nav = resolveAdminFinanceNavigation({}, defaultYm);
    expect(nav.section).toBe("visao");
    expect(nav.pagarView).toBe("contas");
    expect(nav.competenceYm).toBe(defaultYm);
  });

  it("?tab=receber abre Receber (legado)", () => {
    const nav = resolveAdminFinanceNavigation({ tab: "receber" }, defaultYm);
    expect(nav.section).toBe("receber");
  });

  it("?tab=pagar-real abre Pagar › Contas a pagar (legado)", () => {
    const nav = resolveAdminFinanceNavigation({ tab: "pagar-real" }, defaultYm);
    expect(nav.section).toBe("pagar");
    expect(nav.pagarView).toBe("contas");
  });

  it("?tab=pagar abre Pagar › Comissões e projeção (legado)", () => {
    const nav = resolveAdminFinanceNavigation({ tab: "pagar" }, defaultYm);
    expect(nav.section).toBe("pagar");
    expect(nav.pagarView).toBe("comissoes");
  });

  it("?secao=pagar&visao=passivos abre Passivos", () => {
    const nav = resolveAdminFinanceNavigation(
      { secao: "pagar", visao: "passivos" },
      defaultYm,
    );
    expect(nav.section).toBe("pagar");
    expect(nav.pagarView).toBe("passivos");
  });

  it("?competencia= altera mês do DRE na visão geral", () => {
    const nav = resolveAdminFinanceNavigation(
      { competencia: "2026-08" },
      defaultYm,
    );
    expect(nav.competenceYm).toBe("2026-08");
  });

  it("legado ?tab= tem prioridade sobre ?secao=", () => {
    const nav = resolveAdminFinanceNavigation(
      { tab: "receber", secao: "configuracoes" },
      defaultYm,
    );
    expect(nav.section).toBe("receber");
  });
});

describe("adminFinanceMainTabHref", () => {
  it("Visão geral sem query quando for padrão", () => {
    expect(adminFinanceMainTabHref("visao")).toBe("/admin/financeiro");
  });
});

describe("adminFinancePagarViewHref", () => {
  it("inclui competência quando informada", () => {
    expect(adminFinancePagarViewHref("contas", "2026-11")).toBe(
      "/admin/financeiro?secao=pagar&visao=contas&competencia=2026-11",
    );
  });
});