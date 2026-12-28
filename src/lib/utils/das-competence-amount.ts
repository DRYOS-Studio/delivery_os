import { computeTaxMonthlyAmount } from "@/lib/utils/operation-tax";
import {
  sumTaxableRevenueByOperationForMonth,
  type ChargeTaxableSlice,
} from "@/lib/utils/operation-taxable-revenue";

export type DasTaxFinancialInput = {
  operation_id: string;
  tax_rate_pct: number | null;
};

/** DAS por competência: receita da competência × alíquota, inclusive operações já encerradas. */
export function computeDasAmountForCompetenceYm(
  charges: ReadonlyArray<ChargeTaxableSlice>,
  financials: ReadonlyArray<DasTaxFinancialInput>,
  competenceYm: string,
): number {
  const taxBaseByOp = sumTaxableRevenueByOperationForMonth(charges, competenceYm);
  const taxRateByOp = new Map(
    financials.map((f) => [f.operation_id, f.tax_rate_pct] as const),
  );
  let totalTax = 0;
  for (const [opId, base] of taxBaseByOp) {
    totalTax += computeTaxMonthlyAmount(base, taxRateByOp.get(opId) ?? null);
  }
  return Math.round(totalTax * 100) / 100;
}