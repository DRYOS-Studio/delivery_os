"use client";

import { useFinancialValuesHidden } from "@/components/financial-privacy/FinancialPrivacyProvider";
import {
  displayFinancialCurrency,
  displayFinancialNumber,
  displayFinancialPercent,
  displayFinancialPercentMaxDigits,
  type DisplayPercentOptions,
} from "@/lib/financial-privacy/format-display";
import { cn } from "@/lib/utils/cn";

export type FinancialValueKind = "currency" | "percent" | "number";

type Props = {
  kind: FinancialValueKind;
  value: number | null | undefined;
  /** Só para kind=percent; padrão 1 casa. */
  fractionDigits?: number;
  /** Quando definido, usa até N casas (ex.: 3 no histórico de comissão). */
  maximumFractionDigits?: number;
  /** Só kind=number: casas decimais visíveis. */
  numberMaxFractionDigits?: number;
  className?: string;
  title?: string;
};

function formatText(
  kind: FinancialValueKind,
  value: number | null | undefined,
  hidden: boolean,
  percentOpts?: DisplayPercentOptions,
  maximumFractionDigits?: number,
  numberMaxFractionDigits?: number,
): string {
  switch (kind) {
    case "currency":
      return displayFinancialCurrency(value, hidden);
    case "percent":
      if (maximumFractionDigits !== undefined) {
        return displayFinancialPercentMaxDigits(
          value,
          hidden,
          maximumFractionDigits,
        );
      }
      return displayFinancialPercent(value, hidden, percentOpts);
    case "number":
      return displayFinancialNumber(
        value,
        hidden,
        numberMaxFractionDigits ?? 0,
      );
    default: {
      const _x: never = kind;
      return _x;
    }
  }
}

export function FinancialValue({
  kind,
  value,
  fractionDigits,
  maximumFractionDigits,
  numberMaxFractionDigits,
  className,
  title,
}: Props): React.JSX.Element {
  const hidden = useFinancialValuesHidden();
  const visible = formatText(
    kind,
    value,
    false,
    fractionDigits !== undefined ? { fractionDigits } : undefined,
    maximumFractionDigits,
    numberMaxFractionDigits,
  );
  const shown = formatText(
    kind,
    value,
    hidden,
    fractionDigits !== undefined ? { fractionDigits } : undefined,
    maximumFractionDigits,
    numberMaxFractionDigits,
  );
  const ariaLabel = hidden && value != null ? "Valor oculto" : undefined;

  return (
    <span
      className={cn("tabular-nums", className)}
      title={hidden ? ariaLabel : title ?? visible}
      aria-label={ariaLabel}
      suppressHydrationWarning
    >
      {shown}
    </span>
  );
}