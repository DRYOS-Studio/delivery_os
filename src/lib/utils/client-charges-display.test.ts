import { describe, expect, it } from "vitest";
import type { ClientChargeRow } from "@/lib/db/queries/client-charges";
import {
  chargeShowsDiscountBreakdown,
  competenceDiffersFromDueMonth,
  groupClientChargesForDisplay,
  isClientChargeOpen,
} from "@/lib/utils/client-charges-display";

function row(
  partial: Partial<ClientChargeRow> & Pick<ClientChargeRow, "id" | "effectiveStatus" | "dueDate">,
): ClientChargeRow {
  return {
    clientId: "11111111-1111-4111-8111-111111111111",
    clientContractId: null,
    operationId: null,
    chargeType: "mensalidade",
    competence: partial.dueDate,
    amount: 1000,
    discountKind: "none",
    discountInput: null,
    discountAmount: 0,
    netDue: 1000,
    status: partial.effectiveStatus,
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
    createdAt: "2026-01-01",
    updatedAt: "2026-01-01",
    ...partial,
  };
}

describe("isClientChargeOpen", () => {
  it("trata prevista, emitida e atrasada como aberto", () => {
    expect(isClientChargeOpen(row({ id: "a", effectiveStatus: "prevista", dueDate: "2026-03-01" }))).toBe(true);
    expect(isClientChargeOpen(row({ id: "b", effectiveStatus: "emitida", dueDate: "2026-03-01" }))).toBe(true);
    expect(isClientChargeOpen(row({ id: "c", effectiveStatus: "atrasada", dueDate: "2026-01-01" }))).toBe(true);
  });

  it("exclui paga e cancelada", () => {
    expect(isClientChargeOpen(row({ id: "d", effectiveStatus: "paga", dueDate: "2026-01-01" }))).toBe(false);
    expect(isClientChargeOpen(row({ id: "e", effectiveStatus: "cancelada", dueDate: "2026-01-01" }))).toBe(false);
  });
});

describe("groupClientChargesForDisplay", () => {
  it("ordena abertas por vencimento ascendente e pagas pela data de pagamento descendente", () => {
    const charges = [
      row({ id: "open-late", effectiveStatus: "atrasada", dueDate: "2026-03-15" }),
      row({ id: "open-early", effectiveStatus: "prevista", dueDate: "2026-01-10" }),
      row({
        id: "paid-old",
        effectiveStatus: "paga",
        dueDate: "2025-12-01",
        paidAt: "2025-12-05",
        paidAmount: 1000,
        openAmount: 0,
      }),
      row({
        id: "paid-new",
        effectiveStatus: "paga",
        dueDate: "2026-02-01",
        paidAt: "2026-02-08",
        paidAmount: 1000,
        openAmount: 0,
      }),
      row({ id: "canceled", effectiveStatus: "cancelada", dueDate: "2026-04-01", openAmount: 0 }),
    ];

    const { open, paid, canceled, other } = groupClientChargesForDisplay(charges);

    expect(open.map((c) => c.id)).toEqual(["open-early", "open-late"]);
    expect(paid.map((c) => c.id)).toEqual(["paid-new", "paid-old"]);
    expect(canceled.map((c) => c.id)).toEqual(["canceled"]);
    expect(other).toHaveLength(0);
  });
});

describe("chargeShowsDiscountBreakdown", () => {
  it("valor único sem desconto nem divergência", () => {
    expect(
      chargeShowsDiscountBreakdown({ amount: 1500, netDue: 1500, discountAmount: 0 }),
    ).toBe(false);
  });

  it("mostra breakdown com desconto ou bruto diferente do líquido", () => {
    expect(
      chargeShowsDiscountBreakdown({ amount: 2000, netDue: 1800, discountAmount: 200 }),
    ).toBe(true);
    expect(
      chargeShowsDiscountBreakdown({ amount: 2000, netDue: 1900, discountAmount: 0 }),
    ).toBe(true);
  });
});

describe("competenceDiffersFromDueMonth", () => {
  it("compara mês/ano sem fuso", () => {
    expect(competenceDiffersFromDueMonth("2026-01-15", "2026-01-28")).toBe(false);
    expect(competenceDiffersFromDueMonth("2026-01-31", "2026-02-01")).toBe(true);
  });
});