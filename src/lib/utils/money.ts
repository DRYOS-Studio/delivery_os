import { MASK_MONEY_BRL } from "@/lib/financial-privacy/constants";

const BR = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export type FormatMoneyOptions = {
  hidden?: boolean;
};

export function formatMoneyBR(
  value: number | null | undefined,
  options?: FormatMoneyOptions,
): string {
  if (value === null || value === undefined) return "—";
  if (options?.hidden) return MASK_MONEY_BRL;
  return BR.format(value);
}

export type ParseMoneyResult =
  | { kind: "empty" }
  | { kind: "invalid" }
  | { kind: "ok"; value: number };

export function parseMoneyInput(input: string): ParseMoneyResult {
  const trimmed = input.trim();
  if (!trimmed) return { kind: "empty" };
  const cleaned = trimmed
    .replace(/R\$\s*/i, "")
    .replace(/\s/g, "");
  if (!/[0-9]/.test(cleaned)) return { kind: "invalid" };

  let normalized: string;
  if (cleaned.includes(",")) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (/^\.\d+$/.test(cleaned)) {
    normalized = `0${cleaned}`;
  } else if (/\.\d{1,2}$/.test(cleaned) && !/\d{1,3}\.\d{3}/.test(cleaned)) {
    normalized = cleaned;
  } else if (/^,\d+$/.test(cleaned)) {
    normalized = `0${cleaned.replace(",", ".")}`;
  } else {
    normalized = cleaned.replace(/\./g, "");
  }
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return { kind: "invalid" };
  const n = Number(normalized);
  if (!Number.isFinite(n)) return { kind: "invalid" };
  return { kind: "ok", value: n };
}

export function parseMoneyBR(input: string): number | null {
  const r = parseMoneyInput(input);
  if (r.kind === "ok") return r.value;
  return null;
}
