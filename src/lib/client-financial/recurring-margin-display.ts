import type { PillVariant } from "@/components/ui/Pill";
import type { RecurringMarginResult } from "@/lib/client-financial/recurring-margin";
import { formatRecurringMarginPct } from "@/lib/client-financial/recurring-margin";

export function recurringMarginPillVariant(
  margin: RecurringMarginResult,
): PillVariant {
  if (margin.kind !== "ok") return "neutral";
  if (margin.belowAlert || margin.projected?.belowAlert) return "warning";
  if (!margin.hasDirectCost) return "neutral";
  return "sage";
}

export function recurringMarginMetricVariant(
  margin: RecurringMarginResult,
): PillVariant | undefined {
  if (margin.kind !== "ok") return undefined;
  if (margin.belowAlert || margin.projected?.belowAlert) return "warning";
  if (!margin.hasDirectCost) return undefined;
  return "sage";
}

export function formatRecurringMarginListLabel(
  margin: RecurringMarginResult,
): string {
  if (margin.kind === "internal") return "Interno";
  if (margin.kind === "no_mrr") return "—";
  if (margin.kind === "tax_unconfigured") return "—";
  return formatRecurringMarginPct(margin.pct);
}