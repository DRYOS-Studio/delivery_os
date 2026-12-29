import type { ClientFinancialSummary } from "@/lib/db/queries/client-financial-summary";
import type { ClientChargeHighlight } from "@/lib/client-financial/charge-highlight";
import type { RecurringMarginResult } from "@/lib/client-financial/recurring-margin";

export type PlannedFutureChargeLine = {
  dueDate: string;
  amount: number;
  chargeType: string;
};

export type EnrichedClientFinancialSummary = ClientFinancialSummary & {
  clientSlug: string;
  recurringMargin: RecurringMarginResult;
  /** Soma de custos mensais (todas operações ativas) para cliente interno DRYOS. */
  internalMonthlyCost: number | null;
  chargeHighlight: ClientChargeHighlight;
  plannedFutureCharges: PlannedFutureChargeLine[];
};