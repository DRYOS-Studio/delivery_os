import { parseMoneyInput } from "@/lib/utils/money";
import { parseFinancialPercentInput } from "@/lib/utils/financial-percent";

export type FieldValidity =
  | { status: "ok" }
  | { status: "empty" }
  | { status: "invalid" };

export function assessMoneyFieldText(
  text: string,
  required: boolean,
): FieldValidity {
  const trimmed = text.trim();
  if (!trimmed) {
    return required ? { status: "empty" } : { status: "ok" };
  }
  const parsed = parseMoneyInput(trimmed);
  if (parsed.kind === "invalid") return { status: "invalid" };
  if (parsed.kind === "empty") {
    return required ? { status: "empty" } : { status: "ok" };
  }
  return { status: "ok" };
}

export function assessPercentFieldText(
  text: string,
  required: boolean,
): FieldValidity {
  const trimmed = text.trim();
  if (!trimmed) {
    return required ? { status: "empty" } : { status: "ok" };
  }
  const parsed = parseFinancialPercentInput(trimmed);
  if (parsed.kind === "invalid") return { status: "invalid" };
  if (parsed.kind === "empty") {
    return required ? { status: "empty" } : { status: "ok" };
  }
  return { status: "ok" };
}

export function fieldValidityIsBlocking(
  v: FieldValidity,
): boolean {
  return v.status === "invalid" || v.status === "empty";
}