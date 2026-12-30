import type { RecurringMarginResult } from "@/lib/client-financial/recurring-margin";

/** Subconjunto serializável para lista (sem breakdown / custos internos). */
export type RecurringMarginListDisplay =
  | { kind: "internal" }
  | { kind: "no_mrr" }
  | { kind: "tax_unconfigured" }
  | {
      kind: "ok";
      pct: number | null;
      belowAlert: boolean;
      hasDirectCost: boolean;
      projected?: {
        pct: number | null;
        belowAlert: boolean;
        effectiveFrom: string;
      };
    };

export function toRecurringMarginListDisplay(
  margin: RecurringMarginResult,
): RecurringMarginListDisplay {
  if (margin.kind === "internal") return { kind: "internal" };
  if (margin.kind === "no_mrr") return { kind: "no_mrr" };
  if (margin.kind === "tax_unconfigured") return { kind: "tax_unconfigured" };
  const base = {
    kind: "ok" as const,
    pct: margin.pct,
    belowAlert: margin.belowAlert,
    hasDirectCost: margin.hasDirectCost,
  };
  if (!margin.projected) return base;
  return {
    ...base,
    projected: {
      pct: margin.projected.pct,
      belowAlert: margin.projected.belowAlert,
      effectiveFrom: margin.projected.effectiveFrom,
    },
  };
}