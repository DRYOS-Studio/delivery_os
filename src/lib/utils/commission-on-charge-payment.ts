import { computeCommissionMonthlyAmount } from "@/lib/utils/operation-cost-amount";

/** Comissão % sobre valor pago pelo cliente, líquido de imposto da operação. */
export function commissionAmountOnClientPayment(
  paidAmount: number,
  commissionPercent: number,
  taxRatePct: number | null | undefined,
): number {
  if (paidAmount <= 0 || commissionPercent <= 0) return 0;
  return computeCommissionMonthlyAmount(
    paidAmount,
    commissionPercent,
    taxRatePct,
  );
}

/** Arredonda a 2 casas (centavos). */
export function roundMoney2(value: number): number {
  return Math.round(value * 100) / 100;
}