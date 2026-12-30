import {
  MASK_FINANCIAL_PERCENT,
  MASK_MONEY_BRL,
} from "@/lib/financial-privacy/constants";
import { formatFinancialPercent } from "@/lib/utils/financial-percent";
import { formatMoneyBR } from "@/lib/utils/money";

const BR_MONEY = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function displayFinancialCurrency(
  value: number | null | undefined,
  hidden: boolean,
): string {
  if (value === null || value === undefined) return "—";
  if (hidden) return MASK_MONEY_BRL;
  return BR_MONEY.format(value);
}

export type DisplayPercentOptions = {
  fractionDigits?: number;
};

export function displayFinancialPercent(
  value: number | null | undefined,
  hidden: boolean,
  options?: DisplayPercentOptions,
): string {
  return formatFinancialPercent(value, {
    hidden,
    fractionDigits: options?.fractionDigits ?? 1,
  });
}

/** Percentual financeiro com casas variáveis (até 3 no histórico). */
export function displayFinancialPercentMaxDigits(
  value: number | null | undefined,
  hidden: boolean,
  maximumFractionDigits: number,
): string {
  if (value === null || value === undefined) return "—";
  if (hidden) return MASK_FINANCIAL_PERCENT;
  return `${value.toLocaleString("pt-BR", { maximumFractionDigits })}%`;
}

export function displayFinancialNumber(
  value: number | null | undefined,
  hidden: boolean,
  maximumFractionDigits = 0,
): string {
  if (value === null || value === undefined) return "—";
  if (hidden) return "•••";
  return value.toLocaleString("pt-BR", { maximumFractionDigits });
}

/** Rótulo compacto de meta (ex.: 25_000 → "Meta R$ 25k"). */
export function displayFinancialGoalShort(
  value: number,
  hidden: boolean,
): string {
  if (hidden) return `Meta ${MASK_MONEY_BRL}`;
  if (value >= 1000) {
    const k = value / 1000;
    const label =
      k % 1 === 0
        ? k.toLocaleString("pt-BR", { maximumFractionDigits: 0 })
        : k.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
    return `Meta R$ ${label}k`;
  }
  return `Meta ${formatMoneyBR(value, { hidden: false })}`;
}