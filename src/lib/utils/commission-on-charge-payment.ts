import { computePartnerCommissionMonthlyAmount } from "@/lib/utils/operation-cost-amount";

/** Comissão % sobre valor pago pelo cliente, líquido da alíquota de referência (default 6%). */
export function commissionAmountOnClientPayment(
  paidAmount: number,
  commissionPercent: number,
  _operationTaxRatePct?: number | null | undefined,
): number {
  if (paidAmount <= 0 || commissionPercent <= 0) return 0;
  return computePartnerCommissionMonthlyAmount(paidAmount, commissionPercent);
}

/** Arredonda a 2 casas (centavos). */
export function roundMoney2(value: number): number {
  return Math.round(value * 100) / 100;
}