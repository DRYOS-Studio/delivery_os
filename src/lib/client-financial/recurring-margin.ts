import type { OperationCostBreakdown } from "@/lib/db/queries/operation-costs";
import {
  formatFinancialPercent,
  type FormatFinancialPercentOptions,
} from "@/lib/utils/financial-percent";
import { computeTaxMonthlyAmount } from "@/lib/utils/operation-tax";

export const RECURRING_MARGIN_ALERT_THRESHOLD_PCT = 55;

export type RecurringMarginBreakdownTotals = {
  mrr: number;
  taxOnMrr: number;
  commission: number;
  directCosts: number;
  allocations: number;
};

export type RecurringMarginResult =
  | { kind: "internal" }
  | { kind: "no_mrr" }
  | { kind: "tax_unconfigured" }
  | {
      kind: "ok";
      value: number;
      pct: number | null;
      belowAlert: boolean;
      hasDirectCost: boolean;
      breakdown: RecurringMarginBreakdownTotals;
      projected?: {
        value: number;
        pct: number | null;
        belowAlert: boolean;
        effectiveFrom: string;
        breakdown: RecurringMarginBreakdownTotals;
      };
    };

const EPS = 0.000_001;

export function recurringMarginBelowAlert(pct: number): boolean {
  return pct < RECURRING_MARGIN_ALERT_THRESHOLD_PCT;
}

export function formatRecurringMarginPct(
  pct: number | null,
  options?: Pick<FormatFinancialPercentOptions, "hidden">,
): string {
  return formatFinancialPercent(pct, { ...options, fractionDigits: 1 });
}

type OpSlice = {
  mrr: number;
  taxRatePct: number | null;
  breakdown: OperationCostBreakdown;
};

function commissionFromBreakdown(b: OperationCostBreakdown): number {
  return b.categorySubtotals.comissoes ?? 0;
}

function directCostsFromBreakdown(b: OperationCostBreakdown): number {
  const commission = commissionFromBreakdown(b);
  const nonCommissionAdHoc = b.adHocMonthly - commission;
  return nonCommissionAdHoc + b.allocationsTotal;
}

function totalsFromOps(ops: OpSlice[]): RecurringMarginBreakdownTotals {
  let mrr = 0;
  let taxOnMrr = 0;
  let commission = 0;
  let directCosts = 0;
  let allocations = 0;
  for (const op of ops) {
    const m = op.mrr;
    mrr += m;
    taxOnMrr += computeTaxMonthlyAmount(m, op.taxRatePct);
    const c = commissionFromBreakdown(op.breakdown);
    commission += c;
    directCosts += directCostsFromBreakdown(op.breakdown);
    allocations += op.breakdown.allocationsTotal;
  }
  return { mrr, taxOnMrr, commission, directCosts, allocations };
}

function marginFromTotals(t: RecurringMarginBreakdownTotals): {
  value: number;
  pct: number | null;
} {
  const value =
    t.mrr - t.taxOnMrr - t.directCosts - t.commission;
  const pct = t.mrr > EPS ? (value / t.mrr) * 100 : null;
  return { value, pct };
}

function taxConfiguredForMrr(ops: OpSlice[]): boolean {
  const withMrr = ops.filter((o) => o.mrr > EPS);
  if (withMrr.length === 0) return true;
  return withMrr.every(
    (o) => o.taxRatePct !== null && o.taxRatePct !== undefined,
  );
}

export function computeClientRecurringMargin(input: {
  ops: OpSlice[];
  projectedOps?: OpSlice[] | null;
  projectedFromDate?: string | null;
  isInternalClient: boolean;
}): RecurringMarginResult {
  if (input.isInternalClient) return { kind: "internal" };

  const totals = totalsFromOps(input.ops);
  if (totals.mrr <= EPS) return { kind: "no_mrr" };
  if (!taxConfiguredForMrr(input.ops)) return { kind: "tax_unconfigured" };

  const { value, pct } = marginFromTotals(totals);
  const belowAlert = pct !== null && recurringMarginBelowAlert(pct);
  const hasDirectCost = totals.directCosts > EPS;

  type ProjectedSlice = NonNullable<
    Extract<RecurringMarginResult, { kind: "ok" }>["projected"]
  >;
  let projected: ProjectedSlice | undefined;

  if (input.projectedOps && input.projectedOps.length > 0 && input.projectedFromDate) {
    const pTotals = totalsFromOps(input.projectedOps);
    const pMargin = marginFromTotals(pTotals);
    projected = {
      value: pMargin.value,
      pct: pMargin.pct,
      belowAlert:
        pMargin.pct !== null && recurringMarginBelowAlert(pMargin.pct),
      effectiveFrom: input.projectedFromDate,
      breakdown: pTotals,
    };
  }

  return {
    kind: "ok",
    value,
    pct,
    belowAlert,
    hasDirectCost,
    breakdown: totals,
    ...(projected ? { projected } : {}),
  };
}