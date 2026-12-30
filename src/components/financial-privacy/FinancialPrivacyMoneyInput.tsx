"use client";

import {
  useCallback,
  useEffect,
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
  "value" | "onChange" | "type"
>;

type Props = BaseInputProps & {
  /** Valor numérico real (estado do formulário). */
  numericValue: number | null;
  onNumericValueChange: (next: number | null) => void;
  /** Texto livre enquanto o usuário digita (opcional). */
  inputText?: string;
  onInputTextChange?: (text: string) => void;
};

export function FinancialPrivacyMoneyInput({
  numericValue,
  onNumericValueChange,
  inputText,
  onInputTextChange,
  className,
  onFocus,
  onBlur,
  ...rest
}: Props): React.JSX.Element {
  const hidden = useFinancialValuesHidden();
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState("");
  const id = useId();

  const showMasked = hidden && !focused;

  const visibleFormatted =
    inputText !== undefined && focused
      ? inputText
      : numericValue !== null && numericValue !== undefined
        ? formatMoneyBR(numericValue, { hidden: false })
        : "";

  const displayValue = showMasked
    ? MASK_MONEY_BRL
    : visibleFormatted;

  useEffect(() => {
    if (!focused && inputText === undefined && numericValue !== null) {
      setDraft(formatMoneyBR(numericValue, { hidden: false }));
    }
  }, [numericValue, focused, inputText]);

  const handleFocus = useCallback(
    (e: React.FocusEvent<HTMLInputElement>) => {
      setFocused(true);
      if (inputText !== undefined) {
        onInputTextChange?.(
          numericValue !== null
            ? formatMoneyBR(numericValue, { hidden: false })
            : "",
        );
      } else {
        setDraft(
          numericValue !== null
            ? formatMoneyBR(numericValue, { hidden: false })
            : "",
        );
      }
      onFocus?.(e);
    },
    [numericValue, onFocus, inputText, onInputTextChange],
  );

  const handleBlur = useCallback(
    (e: React.FocusEvent<HTMLInputElement>) => {
      setFocused(false);
      const raw = inputText !== undefined ? inputText : draft;
      const parsed = parseMoneyBR(raw);
      onNumericValueChange(parsed);
      if (inputText !== undefined) {
        onInputTextChange?.(
          parsed !== null ? formatMoneyBR(parsed, { hidden: false }) : "",
        );
      }
      onBlur?.(e);
    },
    [draft, inputText, onBlur, onInputTextChange, onNumericValueChange],
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const next = e.target.value;
      if (inputText !== undefined) {
        onInputTextChange?.(next);
      } else {
        setDraft(next);
      }
      const parsed = parseMoneyBR(next);
      onNumericValueChange(parsed);
    },
    [inputText, onInputTextChange, onNumericValueChange],
  );

  return (
    <input
      {...rest}
      id={rest.id ?? id}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      className={cn("tabular-nums", className)}
      value={inputText !== undefined && focused ? inputText : displayValue}
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
      aria-describedby={
        hidden && !focused ? `${id}-masked` : rest["aria-describedby"]
      }
    />
  );
}

/** Input de percentual financeiro com máscara fora de foco. */
type PercentProps = BaseInputProps & {
  numericValue: number | null;
  onNumericValueChange: (next: number | null) => void;
  maximumFractionDigits?: number;
};

export function FinancialPrivacyPercentInput({
  numericValue,
  onNumericValueChange,
  maximumFractionDigits = 2,
  className,
  onFocus,
  onBlur,
  ...rest
}: PercentProps): React.JSX.Element {
  const hidden = useFinancialValuesHidden();
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState("");

  const formatVisible = (n: number | null) =>
    n === null
      ? ""
      : `${n.toLocaleString("pt-BR", { maximumFractionDigits })}`;

  const showMasked = hidden && !focused;
  const displayValue = showMasked
    ? "••%"
    : focused
      ? draft
      : formatVisible(numericValue);

  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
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
    />
  );
}

export function financialMoneyInputPreview(
  value: number | null,
  hidden: boolean,
): string {
  return displayFinancialCurrency(value, hidden);
}