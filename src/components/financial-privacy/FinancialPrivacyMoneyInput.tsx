"use client";

import {
  useCallback,
  useId,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import { useFinancialValuesHidden } from "@/components/financial-privacy/FinancialPrivacyProvider";
import { MASK_MONEY_BRL } from "@/lib/financial-privacy/constants";
import { displayFinancialCurrency } from "@/lib/financial-privacy/format-display";
import { formatMoneyBR, parseMoneyBR } from "@/lib/utils/money";
import {
  formatFinancialPercentEditable,
  parseFinancialPercentInput,
} from "@/lib/utils/financial-percent";
import { cn } from "@/lib/utils/cn";

type BaseInputProps = Omit<
  ComponentProps<"input">,
  "value" | "onChange" | "type" | "name"
>;

type Props = BaseInputProps & {
  name?: string;
  numericValue: number | null;
  onNumericValueChange: (next: number | null) => void;
  required?: boolean;
};

export function FinancialPrivacyMoneyInput({
  numericValue,
  onNumericValueChange,
  name,
  className,
  onFocus,
  onBlur,
  disabled,
  required,
  ...rest
}: Props): React.JSX.Element {
  const hidden = useFinancialValuesHidden();
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState("");
  const focusSnapshot = useRef("");
  const id = useId();

  const showMasked = hidden && !focused;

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
      const text =
        numericValue !== null
          ? formatMoneyBR(numericValue, { hidden: false })
          : "";
      focusSnapshot.current = text;
      setDraft(text);
      onFocus?.(e);
    },
    [numericValue, onFocus],
  );

  const handleBlur = useCallback(
    (e: React.FocusEvent<HTMLInputElement>) => {
      setFocused(false);
      if (draft.trim() === focusSnapshot.current.trim()) {
        onBlur?.(e);
        return;
      }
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
        <input
          type="hidden"
          name={name}
          value={hiddenSubmit ?? ""}
          disabled={disabled}
          required={required}
        />
      ) : null}
      <input
        {...rest}
        id={rest.id ?? id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        disabled={disabled}
        readOnly={showMasked}
        required={required && name === undefined}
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
  required?: boolean;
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
  required,
  ...rest
}: PercentProps): React.JSX.Element {
  const hidden = useFinancialValuesHidden();
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState("");
  const [parseError, setParseError] = useState<string | null>(null);
  const focusSnapshot = useRef("");

  const formatVisible = (n: number | null) =>
    n === null
      ? ""
      : formatFinancialPercentEditable(n, maximumFractionDigits);

  const showMasked = hidden && !focused;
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

  const commitDraft = useCallback(
    (text: string): boolean => {
      const parsed = parseFinancialPercentInput(text);
      if (parsed.kind === "empty") {
        setParseError(null);
        onNumericValueChange(null);
        return true;
      }
      if (parsed.kind === "invalid") {
        setParseError("Informe um percentual válido (ex.: 6,5 ou 12.125).");
        return false;
      }
      setParseError(null);
      onNumericValueChange(parsed.value);
      return true;
    },
    [onNumericValueChange],
  );

  return (
    <>
      {name !== undefined ? (
        <input
          type="hidden"
          name={name}
          value={hiddenSubmit ?? ""}
          disabled={disabled}
          required={required}
        />
      ) : null}
      <input
        {...rest}
        type="text"
        inputMode="decimal"
        disabled={disabled}
        readOnly={showMasked}
        required={required && name === undefined}
        aria-invalid={parseError ? true : undefined}
        aria-describedby={parseError ? `${rest.id}-pct-err` : undefined}
        className={cn("tabular-nums", className)}
        value={displayValue}
        onFocus={(e) => {
          setFocused(true);
          const text = formatVisible(numericValue);
          focusSnapshot.current = text;
          setDraft(text);
          setParseError(null);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          if (draft.trim() === focusSnapshot.current.trim()) {
            onBlur?.(e);
            return;
          }
          const ok = commitDraft(draft);
          if (!ok) {
            setDraft(formatVisible(numericValue));
          }
          onBlur?.(e);
        }}
        onChange={(e) => {
          const next = e.target.value;
          setDraft(next);
          setParseError(null);
          const parsed = parseFinancialPercentInput(next);
          if (parsed.kind === "ok") {
            onNumericValueChange(parsed.value);
          } else if (parsed.kind === "empty") {
            onNumericValueChange(null);
          }
        }}
        aria-label={showMasked ? "Percentual oculto" : rest["aria-label"]}
      />
      {parseError ? (
        <p
          id={`${rest.id}-pct-err`}
          className="text-xs text-critical mt-1"
          role="alert"
        >
          {parseError}
        </p>
      ) : null}
    </>
  );
}

export function financialMoneyInputPreview(
  value: number | null,
  hidden: boolean,
): string {
  return displayFinancialCurrency(value, hidden);
}