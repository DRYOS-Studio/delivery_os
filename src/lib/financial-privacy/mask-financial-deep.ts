import {
  MASK_FINANCIAL_PERCENT,
  MASK_MONEY_BRL,
} from "@/lib/financial-privacy/constants";

const MONEY_FIELD =
  /^(amount|monthly_value|monthly_recurring_revenue|monthly_fixed_cost|hourly_rate|monthly_compensation|monthly_cost|net_due|paid_amount|discount_amount|discount_input|gateway_fee|net_received|setup_fee|setup|fee|mrr|open_amount|initial_cash_balance|monthly_profit_goal)$/i;

const PERCENT_FIELD =
  /(percent|pct|rate|aliquot|margin|commission|tax|discount_percent)/i;

function isMoneyKey(key: string): boolean {
  return MONEY_FIELD.test(key) || key.endsWith("_amount") || key === "net";
}

function isPercentKey(key: string): boolean {
  return PERCENT_FIELD.test(key);
}

function maskScalarForKey(key: string | undefined, value: number): string {
  if (key && isPercentKey(key)) return MASK_FINANCIAL_PERCENT;
  if (key && isMoneyKey(key)) return MASK_MONEY_BRL;
  return "•••";
}

function maskStringNumber(key: string | undefined, raw: string): string {
  const n = Number(String(raw).replace(",", "."));
  if (!Number.isFinite(n)) return raw;
  return maskScalarForKey(key, n);
}

/**
 * Máscara recursiva de payloads de atividade / JSON técnico.
 * Substitui valores financeiros por tokens canônicos, preservando shape.
 */
export function maskFinancialDeep(
  value: unknown,
  key?: string,
): unknown {
  if (value === null || value === undefined) return value;

  if (typeof value === "number" && Number.isFinite(value)) {
    if (key && (isMoneyKey(key) || isPercentKey(key))) {
      return maskScalarForKey(key, value);
    }
    return value;
  }

  if (typeof value === "string") {
    if (key && (isMoneyKey(key) || isPercentKey(key))) {
      return maskStringNumber(key, value);
    }
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => maskFinancialDeep(item, key));
  }

  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (k === "discount" && v && typeof v === "object" && !Array.isArray(v)) {
        out[k] = maskFinancialDeep(v, "discount");
        continue;
      }
      out[k] = maskFinancialDeep(v, k);
    }
    return out;
  }

  return value;
}

export function stringifyActivityJson(
  value: unknown,
  hidden: boolean,
): string {
  if (value === null || value === undefined) return "—";
  try {
    const payload = hidden ? maskFinancialDeep(value) : value;
    return JSON.stringify(payload, null, 2);
  } catch {
    return String(value);
  }
}