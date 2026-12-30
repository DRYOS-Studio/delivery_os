import { getServerFinancialValuesHidden } from "@/lib/financial-privacy/server";
import {
  formatFinancialPercent,
  formatFinancialPercentWhole,
} from "@/lib/utils/financial-percent";
import { formatMoneyBR } from "@/lib/utils/money";
import { formatMarginPct } from "@/lib/utils/margin";
import { formatRecurringMarginPct } from "@/lib/client-financial/recurring-margin";

export type FinancialFormatters = {
  hidden: boolean;
  money: (value: number | null | undefined) => string;
  financialPercent: (
    pct: number | null | undefined,
    fractionDigits?: number,
  ) => string;
  financialPercentWhole: (pct: number | null) => string;
  marginPct: (pct: number | null) => string;
  recurringMarginPct: (pct: number | null) => string;
};

export async function getFinancialFormatters(): Promise<FinancialFormatters> {
  const hidden = await getServerFinancialValuesHidden();
  return {
    hidden,
    money: (value) => formatMoneyBR(value, { hidden }),
    financialPercent: (pct, fractionDigits) =>
      formatFinancialPercent(
        pct,
        fractionDigits !== undefined ? { hidden, fractionDigits } : { hidden },
      ),
    financialPercentWhole: (pct) => formatFinancialPercentWhole(pct, { hidden }),
    marginPct: (pct) => formatMarginPct(pct, { hidden }),
    recurringMarginPct: (pct) => formatRecurringMarginPct(pct, { hidden }),
  };
}