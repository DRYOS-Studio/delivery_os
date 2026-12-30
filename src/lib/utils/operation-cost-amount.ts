import type { OperationCostCategory } from "@/lib/utils/operation-cost-category";
import {
  isAutoFixedMonthlyCommissionCost,
  isAutoPercentCommissionCost,
  type OperationCostCommissionMode,
} from "@/lib/utils/operation-cost-commission-mode";
import { partnerCommissionReferenceTaxPctForActivated } from "@/lib/utils/partner-commission-rules";
import { partnerCommissionReferenceTaxRatePct } from "@/lib/utils/partner-commission-reference-tax";
import { computeTaxMonthlyAmount } from "@/lib/utils/operation-tax";

export type OperationCostAmountFields = {
  category: OperationCostCategory;
  amount: number | null;
  commissionPercent: number | null;
  commissionMode?: OperationCostCommissionMode;
};

export type OperationCostFinanceContext = {
  chargedRevenue?: number | null;
  taxRatePct?: number | null;
};

/**
 * Base da comissão %: valor cobrado (MRR) menos imposto. Sem imposto, base = MRR.
 */
export function computeCommissionBaseRevenue(
  chargedRevenue: number | null | undefined,
  taxRatePct: number | null | undefined,
): number {
  const mrr = chargedRevenue ?? 0;
  if (mrr <= 0) return 0;
  const tax = computeTaxMonthlyAmount(chargedRevenue, taxRatePct);
  return Math.max(0, mrr - tax);
}

/**
 * Valor mensal efetivo em R$: comissão % sobre base líquida de imposto;
 * legado em comissões continua em R$ fixo quando percent é null.
 */
export function computeCommissionMonthlyAmount(
  chargedRevenue: number | null | undefined,
  commissionPercent: number | null | undefined,
  taxRatePct?: number | null,
): number {
  const base = computeCommissionBaseRevenue(chargedRevenue, taxRatePct);
  const rate = commissionPercent ?? 0;
  if (base <= 0 || rate <= 0) return 0;
  return (base * rate) / 100;
}

export function computePartnerCommissionBaseOnPaid(
  paidAmount: number,
  referenceTaxPct: number,
): number {
  if (paidAmount <= 0) return 0;
  const tax = (paidAmount * referenceTaxPct) / 100;
  return Math.max(0, paidAmount - tax);
}

/** Comissão de parceiro %: base = valor × (1 − % ref); independente do imposto real da operação. */
export function computePartnerCommissionMonthlyAmount(
  chargedRevenue: number | null | undefined,
  commissionPercent: number | null | undefined,
  options?: { rulesV2Activated?: boolean },
): number {
  const configured = partnerCommissionReferenceTaxRatePct();
  const referenceTax = partnerCommissionReferenceTaxPctForActivated(
    options?.rulesV2Activated ?? false,
    configured,
  );
  const mrr = chargedRevenue ?? 0;
  if (mrr <= 0) return 0;
  const rate = commissionPercent ?? 0;
  if (rate <= 0) return 0;
  const base = computePartnerCommissionBaseOnPaid(mrr, referenceTax);
  return (base * rate) / 100;
}

export function resolveOperationCostMonthlyAmount(
  cost: OperationCostAmountFields,
  finance?: OperationCostFinanceContext,
  options?: { rulesV2Activated?: boolean },
): number {
  const shape = {
    category: cost.category,
    commissionPercent: cost.commissionPercent,
    amount: cost.amount,
    commissionMode: cost.commissionMode ?? null,
  };
  if (isAutoPercentCommissionCost(shape)) {
    return computePartnerCommissionMonthlyAmount(
      finance?.chargedRevenue,
      cost.commissionPercent,
      options,
    );
  }
  if (isAutoFixedMonthlyCommissionCost(shape)) {
    return cost.amount ?? 0;
  }
  return cost.amount ?? 0;
}

export function isCommissionPercentCost(
  cost: OperationCostAmountFields,
): boolean {
  return isAutoPercentCommissionCost({
    category: cost.category,
    commissionPercent: cost.commissionPercent,
    amount: cost.amount,
    commissionMode: cost.commissionMode ?? null,
  });
}
