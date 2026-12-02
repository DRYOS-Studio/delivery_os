import { describe, expect, it } from "vitest";
import { partnerCommissionLineStatus } from "@/lib/utils/partner-commission-line-status";

describe("partnerCommissionLineStatus", () => {
  it("caso Health: despesa paga na cobrança aparece como paga, com a data", () => {
    const s = partnerCommissionLineStatus({
      kind: "recebimento_comissao",
      paidAmount: 989.63,
      pendingAmount: 0,
      paidAt: "2026-11-28",
    });
    expect(s.state).toBe("pago");
    expect(s.label).toBe("Pago em 28/11/2026");
    expect(s.variant).toBe("sage");
  });

  it("desfazer pagamento na cobrança volta a pendente", () => {
    const s = partnerCommissionLineStatus({
      kind: "recebimento_comissao",
      paidAmount: 0,
      pendingAmount: 989.63,
      paidAt: null,
    });
    expect(s.state).toBe("pendente");
    expect(s.label).toBe("Pendente");
  });

  it("pagamento parcial (legado por custo + ajuste manual)", () => {
    const s = partnerCommissionLineStatus({
      kind: "recurso_mensal",
      paidAmount: 50,
      pendingAmount: 44,
      paidAt: "2026-11-10",
    });
    expect(s.state).toBe("parcial");
    expect(s.label).toBe("Pago em parte em 10/11/2026");
  });

  it("pago sem data conhecida não inventa data", () => {
    const s = partnerCommissionLineStatus({
      kind: "recebimento_comissao",
      paidAmount: 94,
      pendingAmount: 0,
      paidAt: null,
    });
    expect(s.label).toBe("Pago");
  });

  it("ajuste manual é rotulado como ajuste", () => {
    const s = partnerCommissionLineStatus({
      kind: "ajuste_manual",
      paidAmount: 20,
      pendingAmount: 0,
      paidAt: "2026-11-05",
    });
    expect(s.state).toBe("ajuste");
    expect(s.label).toBe("Ajuste pago em 05/11/2026");
  });
});
