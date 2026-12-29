import type { ClientChargeRow } from "@/lib/db/queries/client-charges";
import {
  clientChargeOpenAmount,
  effectiveClientChargeStatus,
} from "@/lib/utils/client-charge-status";

export function remapClientChargesAsOf(
  charges: readonly ClientChargeRow[],
  asOf: string,
): ClientChargeRow[] {
  return charges.map((c) => {
    const statusInput = {
      status: c.status,
      dueDate: c.dueDate,
      netDue: c.netDue,
      paidAmount: c.paidAmount,
    };
    return {
      ...c,
      effectiveStatus: effectiveClientChargeStatus(statusInput, asOf),
      openAmount: clientChargeOpenAmount(statusInput, asOf),
    };
  });
}

export type ClientChargeHighlight =
  | { kind: "overdue"; amount: number }
  | { kind: "next"; amount: number; dueDate: string }
  | { kind: "empty" };

export function pickClientChargeHighlight(
  charges: readonly ClientChargeRow[],
): ClientChargeHighlight {
  let overdue = 0;
  for (const c of charges) {
    if (c.effectiveStatus === "atrasada" && c.openAmount > 0) {
      overdue += c.openAmount;
    }
  }
  if (overdue > 0) {
    return { kind: "overdue", amount: overdue };
  }

  const openFuture = charges
    .filter((c) => c.openAmount > 0 && c.effectiveStatus !== "atrasada")
    .slice()
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  if (openFuture.length === 0) {
    return { kind: "empty" };
  }

  const next = openFuture[0]!;
  return {
    kind: "next",
    amount: next.openAmount,
    dueDate: next.dueDate,
  };
}

export function listPlannedFutureCharges(
  charges: readonly ClientChargeRow[],
  asOfDate: string,
): ClientChargeRow[] {
  return charges
    .filter(
      (c) =>
        c.status === "prevista" &&
        c.openAmount > 0 &&
        c.dueDate >= asOfDate,
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}