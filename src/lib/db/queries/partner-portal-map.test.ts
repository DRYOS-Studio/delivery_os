import { describe, expect, it } from "vitest";
import { mapPartnerPortalPayload } from "@/lib/db/queries/partner-portal";

// Payload no formato da RPC partner_portal_snapshot(_for_admin) após 20261202180000.
const healthPaid = {
  partner: { id: "cb57f663-09fe-4085-9850-7556818a28e8", name: "Parceiro", commissionPaymentDay: 10 },
  totals: { due: 989.63, paid: 989.63, pending: 0 },
  nextPayment: { date: null, total: 0 },
  referrals: [
    {
      referralId: "00000000-0000-4000-8000-000000000001",
      clientId: "00000000-0000-4000-8000-000000000002",
      clientName: "Health And Performance",
      journeyStatus: "ativo",
      lines: [
        {
          kind: "recebimento_comissao",
          label: "Comissão",
          period: "2026-10",
          dueAmount: "989.63",
          paidAmount: 989.63,
          pendingAmount: 0,
          dueDate: null,
          paidAt: "2026-11-28",
        },
      ],
    },
  ],
};

describe("mapPartnerPortalPayload", () => {
  it("leva a data de pagamento da despesa (paidAt) para a linha", () => {
    const snap = mapPartnerPortalPayload(healthPaid as never);
    const line = snap.referrals[0]?.lines[0];
    expect(line).toMatchObject({
      period: "2026-10",
      dueAmount: 989.63,
      paidAmount: 989.63,
      pendingAmount: 0,
      dueDate: null,
      paidAt: "2026-11-28",
    });
    expect(snap.totals).toEqual({ due: 989.63, paid: 989.63, pending: 0 });
  });

  it("linha pendente (pagamento desfeito) fica sem paidAt e com vencimento", () => {
    const pending = structuredClone(healthPaid);
    const l = pending.referrals[0]!.lines[0]!;
    Object.assign(l, {
      paidAmount: 0,
      pendingAmount: 989.63,
      paidAt: null,
      dueDate: "2026-12-10",
    });
    const line = mapPartnerPortalPayload(pending as never).referrals[0]?.lines[0];
    expect(line?.paidAt).toBeNull();
    expect(line?.dueDate).toBe("2026-12-10");
    expect(line?.pendingAmount).toBe(989.63);
  });

  it("RPC antiga sem paidAt continua funcionando (paidAt = null)", () => {
    const old = structuredClone(healthPaid);
    delete (old.referrals[0]!.lines[0]! as { paidAt?: string }).paidAt;
    const line = mapPartnerPortalPayload(old as never).referrals[0]?.lines[0];
    expect(line?.paidAt).toBeNull();
  });

  it("descarta data malformada", () => {
    const bad = structuredClone(healthPaid);
    bad.referrals[0]!.lines[0]!.paidAt = "28/11/2026";
    const line = mapPartnerPortalPayload(bad as never).referrals[0]?.lines[0];
    expect(line?.paidAt).toBeNull();
  });
});
