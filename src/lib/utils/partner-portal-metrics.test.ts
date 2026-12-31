import { describe, expect, it } from "vitest";
import type { PartnerPortalSnapshot } from "@/lib/db/queries/partner-portal";
import {
  computePartnerPortalMetrics,
  computePartnerPortalNextPayment,
} from "@/lib/utils/partner-portal-metrics";

/** Fixture fictícia da spec (05/03/2027). */
function specExampleSnapshot(): PartnerPortalSnapshot {
  const line = (
    period: string,
    due: number,
    paid: number,
    pending: number,
    dueDate: string | null,
    paidAt: string | null,
  ) => ({
    kind: "recurso_mensal" as const,
    label: "Comissão demo",
    period,
    dueAmount: due,
    paidAmount: paid,
    pendingAmount: pending,
    dueDate,
    paidAt,
  });

  return {
    partner: { id: "p1", name: "Parceiro Exemplo", commissionPaymentDay: 15 },
    totals: { due: 1500, paid: 1000, pending: 500 },
    nextPayment: { date: "2027-03-15", total: 200 },
    referrals: [
      {
        referralId: "r1",
        clientId: "c1",
        clientName: "Cliente Alfa",
        journeyStatus: "ativo",
        lines: [
          line("2027-02", 200, 200, 0, null, "2027-02-10"),
          line("2027-03", 200, 200, 0, null, "2027-03-05"),
          line("2027-04", 200, 0, 200, "2027-03-15", null),
        ],
      },
      {
        referralId: "r2",
        clientId: "c2",
        clientName: "Cliente Beta",
        journeyStatus: "ativo",
        lines: [
          line("2026-12", 300, 300, 0, null, "2026-12-20"),
          line("2027-02", 300, 300, 0, null, "2027-02-12"),
          line("2027-04", 300, 0, 300, "2027-03-15", null),
        ],
      },
      {
        referralId: "r3",
        clientId: "c3",
        clientName: "Cliente Gama",
        journeyStatus: "em_implantacao",
        lines: [],
      },
    ],
  };
}

describe("computePartnerPortalMetrics — exemplo da spec", () => {
  const now = new Date("2027-03-05T15:00:00.000Z");

  it("indicadores em 05/03/2027", () => {
    const m = computePartnerPortalMetrics(specExampleSnapshot(), now);
    expect(m.pendingTotal).toBe(500);
    expect(m.paidTotal).toBe(1000);
    expect(m.paidCurrentYear).toBe(700);
    expect(m.activeClients).toBe(2);
    expect(m.startingClients).toBe(1);
    expect(m.previousMonthCommission).toBe(500);
    expect(m.nextPayment).toEqual({
      kind: "scheduled",
      date: "2027-03-15",
      total: 500,
    });
  });

  it("ignora pendência vencida no próximo pagamento", () => {
    const snap = specExampleSnapshot();
    snap.referrals[0]!.lines.push({
      kind: "recurso_mensal",
      label: "Atrasada",
      period: "2027-01",
      dueAmount: 50,
      paidAmount: 0,
      pendingAmount: 50,
      dueDate: "2027-03-04",
      paidAt: null,
    });
    const flat = snap.referrals.flatMap((r) =>
      r.lines.map((l) => ({ ...l, clientId: r.clientId })),
    );
    const np = computePartnerPortalNextPayment(flat, "2027-03-05");
    expect(np.overdueTotal).toBe(50);
    expect(np.nextPayment).toEqual({
      kind: "scheduled",
      date: "2027-03-15",
      total: 500,
    });
  });

  it("pagamento pago em janeiro/2027 conta no ano mesmo com competência 2026-12", () => {
    const snap = specExampleSnapshot();
    snap.referrals = [
      {
        referralId: "r1",
        clientId: "c1",
        clientName: "Cliente Delta",
        journeyStatus: "ativo",
        lines: [
          {
            kind: "recurso_mensal",
            label: "Dez",
            period: "2026-12",
            dueAmount: 100,
            paidAmount: 100,
            pendingAmount: 0,
            dueDate: null,
            paidAt: "2027-01-10",
          },
        ],
      },
    ];
    snap.totals = { due: 100, paid: 100, pending: 0 };
    const m = computePartnerPortalMetrics(snap, new Date("2027-06-01T12:00:00Z"));
    expect(m.paidCurrentYear).toBe(100);
  });
});