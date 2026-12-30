"use client";

import {
  useCallback,
  useId,
  useState,
  type ComponentProps,
} from "react";
import { useFinancialValuesHidden } from "@/components/financial-privacy/FinancialPrivacyProvider";
import { MASK_MONEY_BRL } from "@/lib/financial-privacy/constants";
import { displayFinancialCurrency } from "@/lib/financial-privacy/format-display";
import { formatMoneyBR, parseMoneyBR } from "@/lib/utils/money";
import { cn } from "@/lib/utils/cn";

type BaseInputProps = Omit<
  ComponentProps<"input">,
  "value" | "onChange" | "type" | "name"
>;

type Props = BaseInputProps & {
  name?: string;
  numericValue: number | null;
  onNumericValueChange: (next: number | null) => void;
};

export function FinancialPrivacyMoneyInput({
  numericValue,
  onNumericValueChange,
  name,
  className,
  onFocus,
  onBlur,
  disabled,
  ...rest
}: Props): React.JSX.Element {
  const hidden = useFinancialValuesHidden();
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState("");
  const id = useId();

  const showMasked = hidden && !focused && !disabled;

  const editingText =
    focused
      ? draft
      : numericValue !== null
        ? formatMoneyBR(numericValue, { hidden: false })
        : "";

  const displayValue = showMasked ? MASK_MONEY_BRL : editingText;

  const handleFocus = useCallback(
    (e: React.FocusEvent<HTMLInputElement>) => {
      setFocused(true);
      setDraft(
        numericValue !== null
          ? formatMoneyBR(numericValue, { hidden: false })
          : "",
      );
      onFocus?.(e);
    },
    [numericValue, onFocus],
  );

  const handleBlur = useCallback(
    (e: React.FocusEvent<HTMLInputElement>) => {
      setFocused(false);
      const parsed = parseMoneyBR(draft);
      onNumericValueChange(parsed);
      onBlur?.(e);
    },
    [draft, onBlur, onNumericValueChange],
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const next = e.target.value;
      setDraft(next);
      onNumericValueChange(parseMoneyBR(next));
    },
    [onNumericValueChange],
  );

  const hiddenSubmit =
    name !== undefined
      ? numericValue !== null && numericValue !== undefined
        ? String(numericValue)
        : ""
      : null;

  return (
    <>
      {name !== undefined ? (
        <input type="hidden" name={name} value={hiddenSubmit ?? ""} />
      ) : null}
      <input
        {...rest}
        id={rest.id ?? id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        disabled={disabled}
        readOnly={showMasked}
        className={cn("tabular-nums", className)}
        value={displayValue}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        aria-label={showMasked ? "Valor oculto" : rest["aria-label"]}
      />
    </>
  );
}

type PercentProps = BaseInputProps & {
  name?: string;
  numericValue: number | null;
  onNumericValueChange: (next: number | null) => void;
  maximumFractionDigits?: number;
};

export function FinancialPrivacyPercentInput({
  numericValue,
  onNumericValueChange,
  maximumFractionDigits = 2,
  name,
  className,
  onFocus,
  onBlur,
  disabled,
  ...rest
}: PercentProps): React.JSX.Element {
  const hidden = useFinancialValuesHidden();
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState("");

  const formatVisible = (n: number | null) =>
    n === null
      ? ""
      : `${n.toLocaleString("pt-BR", { maximumFractionDigits })}`;

  const showMasked = hidden && !focused && !disabled;
  const displayValue = showMasked
    ? "••%"
    : focused
      ? draft
      : formatVisible(numericValue);

  const hiddenSubmit =
    name !== undefined
      ? numericValue !== null && numericValue !== undefined
        ? String(numericValue)
        : ""
      : null;

  return (
    <>
      {name !== undefined ? (
        <input type="hidden" name={name} value={hiddenSubmit ?? ""} />
      ) : null}
      <input
        {...rest}
        type="text"
        inputMode="decimal"
        disabled={disabled}
        readOnly={showMasked}
        className={cn("tabular-nums", className)}
        value={displayValue}
        onFocus={(e) => {
          setFocused(true);
          setDraft(formatVisible(numericValue));
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          const normalized = draft.replace(/\./g, "").replace(",", ".");
          const n = Number(normalized);
          onNumericValueChange(Number.isFinite(n) ? n : null);
          onBlur?.(e);
        }}
        onChange={(e) => {
          const next = e.target.value;
          setDraft(next);
          const normalized = next.replace(/\./g, "").replace(",", ".");
          const n = Number(normalized);
          onNumericValueChange(Number.isFinite(n) ? n : null);
        }}
        aria-label={showMasked ? "Percentual oculto" : rest["aria-label"]}
      />
    </>
  );
}

export function financialMoneyInputPreview(
  value: number | null,
  hidden: boolean,
): string {
  return displayFinancialCurrency(value, hidden);
}