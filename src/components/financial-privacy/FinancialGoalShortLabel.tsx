"use client";

import { useFinancialValuesHidden } from "@/components/financial-privacy/FinancialPrivacyProvider";
import { displayFinancialGoalShort } from "@/lib/financial-privacy/format-display";

export function FinancialGoalShortLabel({
  value,
}: {
  value: number;
}): React.JSX.Element {
  const hidden = useFinancialValuesHidden();
  return (
    <span suppressHydrationWarning>{displayFinancialGoalShort(value, hidden)}</span>
  );
}