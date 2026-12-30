import type { PillVariant } from "@/components/ui/Pill";
import type { RecurringMarginResult } from "@/lib/client-financial/recurring-margin";
import { formatRecurringMarginPct } from "@/lib/client-financial/recurring-margin";
import { formatDateBR } from "@/lib/utils/date";

export function recurringMarginPillVariant(
  margin: RecurringMarginResult,
): PillVariant {
  if (margin.kind !== "ok") return "neutral";
  if (margin.belowAlert) return "warning";
  if (!margin.hasDirectCost) return "neutral";
  return "sage";
}

export function recurringMarginMetricVariant(
  margin: RecurringMarginResult,
): PillVariant | undefined {
  if (margin.kind !== "ok") return undefined;
  if (margin.belowAlert) return "warning";
  if (!margin.hasDirectCost) return undefined;
  return "sage";
}

export function recurringMarginProjectedPillVariant(
  margin: RecurringMarginResult,
): PillVariant {
  if (margin.kind !== "ok" || !margin.projected) return "neutral";
  return margin.projected.belowAlert ? "warning" : "neutral";
}

type DisplayOpts = { financialHidden?: boolean };

/** Ex.: → 40,0% em 01/02/2026 — só quando a projeção cai abaixo de 55%. */
export function formatRecurringMarginProjectedListHint(
  margin: RecurringMarginResult,
  options?: DisplayOpts,
): string | null {
  if (margin.kind !== "ok" || !margin.projected?.belowAlert) return null;
  const pct = formatRecurringMarginPct(
    margin.projected.pct,
    options?.financialHidden !== undefined
      ? { hidden: options.financialHidden }
      : undefined,
  );
  const when = formatDateBR(margin.projected.effectiveFrom);
  return `→ ${pct} em ${when}`;
}

export function formatRecurringMarginProjectedOverviewLabel(
  margin: RecurringMarginResult,
  options?: DisplayOpts,
): string | null {
  if (margin.kind !== "ok" || !margin.projected) return null;
  const pct = formatRecurringMarginPct(
    margin.projected.pct,
    options?.financialHidden !== undefined
      ? { hidden: options.financialHidden }
      : undefined,
  );
  const when = formatDateBR(margin.projected.effectiveFrom);
  return `Projetada ${pct} · ${when}`;
}

export function formatRecurringMarginListLabel(
  margin: RecurringMarginResult,
  options?: DisplayOpts,
): string {
  if (margin.kind === "internal") return "Interno";
  if (margin.kind === "no_mrr") return "—";
  if (margin.kind === "tax_unconfigured") return "—";
  return formatRecurringMarginPct(
    margin.pct,
    options?.financialHidden !== undefined
      ? { hidden: options.financialHidden }
      : undefined,
  );
}