import { MASK_FINANCIAL_PERCENT } from "@/lib/financial-privacy/constants";

export type FormatFinancialPercentOptions = {
  hidden?: boolean;
  /** Casas decimais quando visível (padrão 1). */
  fractionDigits?: number;
};

/**
 * Percentuais ligados a dinheiro: margem, comissão, imposto, meta, variação de caixa/receita.
 * Não usar para progresso de tarefa, capacidade de alocação etc.
 */
export function formatFinancialPercent(
  pct: number | null | undefined,
  options?: FormatFinancialPercentOptions,
): string {
  if (pct === null || pct === undefined) return "—";
  if (options?.hidden) return MASK_FINANCIAL_PERCENT;
  const digits = options?.fractionDigits ?? 1;
  return `${pct.toLocaleString("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}%`;
}

/** Atalho para margem inteira (hero de operação). */
export function formatFinancialPercentWhole(
  pct: number | null,
  options?: Pick<FormatFinancialPercentOptions, "hidden">,
): string {
  if (pct === null) return "—";
  if (options?.hidden) return MASK_FINANCIAL_PERCENT;
  return `${pct.toFixed(0)}%`;
}