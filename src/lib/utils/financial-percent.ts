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

export type ParseFinancialPercentResult =
  | { kind: "empty" }
  | { kind: "invalid" }
  | { kind: "ok"; value: number };

/** Aceita vírgula ou ponto decimal (ex.: 6,5 e 6.5); vazio → empty. */
export function parseFinancialPercentInput(
  input: string,
): ParseFinancialPercentResult {
  let trimmed = input.trim().replace(/%/g, "");
  if (!trimmed) return { kind: "empty" };

  if (/^[.,]\d+$/.test(trimmed)) {
    trimmed = trimmed.startsWith(",") ? `0${trimmed}` : `0${trimmed}`;
  } else if (trimmed.startsWith(",")) {
    trimmed = `0${trimmed}`;
  }

  let normalized: string;
  if (trimmed.includes(",")) {
    normalized = trimmed.replace(/\./g, "").replace(",", ".");
  } else if (/^\d*\.\d+$/.test(trimmed)) {
    normalized = trimmed.startsWith(".") ? `0${trimmed}` : trimmed;
  } else {
    normalized = trimmed.replace(/\./g, "");
  }

  if (!/^\d+(\.\d+)?$/.test(normalized)) return { kind: "invalid" };
  const n = Number(normalized);
  if (!Number.isFinite(n)) return { kind: "invalid" };
  return { kind: "ok", value: n };
}

export function formatFinancialPercentEditable(
  pct: number,
  maximumFractionDigits: number,
): string {
  return pct.toLocaleString("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits,
  });
}