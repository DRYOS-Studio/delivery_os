"use client";

import { useFinancialValuesHidden } from "@/components/financial-privacy/FinancialPrivacyProvider";
import { Pill } from "@/components/ui/Pill";
import type { RecurringMarginListDisplay } from "@/lib/client-financial/recurring-margin-list-display";
import {
  formatRecurringMarginListLabel,
  formatRecurringMarginProjectedListHint,
  recurringMarginPillVariant,
} from "@/lib/client-financial/recurring-margin-display";
import {
  RECURRING_MARGIN_ALERT_THRESHOLD_PCT,
  type RecurringMarginResult,
} from "@/lib/client-financial/recurring-margin";

function asListMarginResult(
  margin: RecurringMarginListDisplay,
): RecurringMarginResult {
  if (margin.kind === "internal") return { kind: "internal" };
  if (margin.kind === "no_mrr") return { kind: "no_mrr" };
  if (margin.kind === "tax_unconfigured") return { kind: "tax_unconfigured" };
  const base = {
    kind: "ok" as const,
    value: 0,
    pct: margin.pct,
    belowAlert: margin.belowAlert,
    hasDirectCost: margin.hasDirectCost,
    breakdown: {
      mrr: 0,
      taxOnMrr: 0,
      commission: 0,
      directCosts: 0,
      allocations: 0,
    },
  };
  if (!margin.projected) return base;
  return {
    ...base,
    projected: {
      value: 0,
      pct: margin.projected.pct,
      belowAlert: margin.projected.belowAlert,
      effectiveFrom: margin.projected.effectiveFrom,
      breakdown: {
        mrr: 0,
        taxOnMrr: 0,
        commission: 0,
        directCosts: 0,
        allocations: 0,
      },
    },
  };
}

export function RecurringMarginListIndicators({
  margin,
  withMarginLabelPrefix = false,
}: {
  margin: RecurringMarginListDisplay;
  withMarginLabelPrefix?: boolean;
}): React.JSX.Element {
  const financialHidden = useFinancialValuesHidden();
  const marginDisplayOpts = { financialHidden };
  const asResult = asListMarginResult(margin);
  const projectedHint = formatRecurringMarginProjectedListHint(
    asResult,
    marginDisplayOpts,
  );
  const marginLabel = formatRecurringMarginListLabel(
    asResult,
    marginDisplayOpts,
  );
  const pillText = withMarginLabelPrefix
    ? `Margem recorrente ${marginLabel}`
    : marginLabel;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Pill variant={recurringMarginPillVariant(asResult)}>{pillText}</Pill>
      {projectedHint ? (
        <span
          title={`Margem projetada abaixo de ${RECURRING_MARGIN_ALERT_THRESHOLD_PCT}%`}
        >
          <Pill variant="warning">{projectedHint}</Pill>
        </span>
      ) : null}
    </span>
  );
}