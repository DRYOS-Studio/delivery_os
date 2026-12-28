import { clientChargeNetDue } from "@/lib/utils/client-charge-amount";
import type { OperationCostBreakdown } from "@/lib/db/queries/operation-costs";
import type { ChargeTaxableSlice } from "@/lib/utils/operation-taxable-revenue";

export type DreCompetenceSummary = {
  competenceYm: string;
  revenue: number;
  costs: number;
  netProfit: number;
  monthlyProfitGoal: number;
  goalPercent: number;
  goalGap: number;
};

export function sumCompetenceRevenue(
  charges: ReadonlyArray<ChargeTaxableSlice>,
  competenceYm: string,
): number {
  let sum = 0;
  for (const ch of charges) {
    if (ch.status === "cancelada") continue;
    if (ch.competence.slice(0, 7) !== competenceYm) continue;
    sum += clientChargeNetDue(ch.amount, ch.discount_amount);
  }
  return Math.round(sum * 100) / 100;
}

export function sumOperationCostsMonthly(
  breakdowns: Iterable<OperationCostBreakdown>,
): number {
  let sum = 0;
  for (const b of breakdowns) {
    sum += b.totalMonthly;
  }
  return Math.round(sum * 100) / 100;
}

export function computeDreCompetenceSummary(input: {
  competenceYm: string;
  charges: ReadonlyArray<ChargeTaxableSlice>;
  operationBreakdowns: Map<string, OperationCostBreakdown>;
  monthlyProfitGoal: number;
}): DreCompetenceSummary {
  const revenue = sumCompetenceRevenue(input.charges, input.competenceYm);
  let costs = 0;
  for (const breakdown of input.operationBreakdowns.values()) {
    costs += breakdown.totalMonthly;
  }
  costs = Math.round(costs * 100) / 100;
  const netProfit = Math.round((revenue - costs) * 100) / 100;
  const goal = Math.max(0, input.monthlyProfitGoal);
  const goalPercent =
    goal > 0 ? Math.round((netProfit / goal) * 10000) / 100 : 0;
  const goalGap = Math.round((goal - netProfit) * 100) / 100;

  return {
    competenceYm: input.competenceYm,
    revenue,
    costs,
    netProfit,
    monthlyProfitGoal: goal,
    goalPercent,
    goalGap,
  };
}