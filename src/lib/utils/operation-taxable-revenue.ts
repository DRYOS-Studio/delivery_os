import { clientChargeNetDue } from "@/lib/utils/client-charge-amount";

export type ChargeTaxableSlice = {
  operation_id: string | null;
  status: string;
  competence: string;
  amount: number;
  discount_amount: number;
};

/** Soma líquido (após desconto) das cobranças válidas da operação na competência do mês (AAAA-MM). */
export function sumOperationTaxableRevenueForMonth(
  charges: ReadonlyArray<ChargeTaxableSlice>,
  operationId: string,
  refYm: string,
): number {
  let sum = 0;
  for (const ch of charges) {
    if (ch.status === "cancelada") continue;
    if (ch.operation_id !== operationId) continue;
    if (ch.competence.slice(0, 7) !== refYm) continue;
    sum += clientChargeNetDue(ch.amount, ch.discount_amount);
  }
  return Math.round(sum * 100) / 100;
}

export function sumTaxableRevenueByOperationForMonth(
  charges: ReadonlyArray<ChargeTaxableSlice>,
  refYm: string,
): Map<string, number> {
  const out = new Map<string, number>();
  for (const ch of charges) {
    if (ch.status === "cancelada") continue;
    if (!ch.operation_id) continue;
    if (ch.competence.slice(0, 7) !== refYm) continue;
    const add = clientChargeNetDue(ch.amount, ch.discount_amount);
    out.set(ch.operation_id, (out.get(ch.operation_id) ?? 0) + add);
  }
  for (const [opId, total] of out) {
    out.set(opId, Math.round(total * 100) / 100);
  }
  return out;
}