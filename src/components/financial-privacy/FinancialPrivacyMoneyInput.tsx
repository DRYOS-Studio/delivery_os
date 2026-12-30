"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import { useFinancialValuesHidden } from "@/components/financial-privacy/FinancialPrivacyProvider";
import {
  FINANCIAL_PRIVACY_INVALID_ATTR,
  FINANCIAL_PRIVACY_VALIDATE_EVENT,
} from "@/lib/financial-privacy/form-submit";
import { MASK_MONEY_BRL } from "@/lib/financial-privacy/constants";
import { displayFinancialCurrency } from "@/lib/financial-privacy/format-display";
import { formatMoneyBR, parseMoneyInput } from "@/lib/utils/money";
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

const MONEY_INVALID_MSG =
  "Informe um valor monetário válido (ex.: 1.234,56 ou 8500).";

function useValidateOnFormEvent(
  ref: React.RefObject<HTMLInputElement | null>,
  validate: () => void,
): void {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const handler = () => validate();
    el.addEventListener(FINANCIAL_PRIVACY_VALIDATE_EVENT, handler);
    return () => el.removeEventListener(FINANCIAL_PRIVACY_VALIDATE_EVENT, handler);
  }, [ref, validate]);
}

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
  const [parseError, setParseError] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const focusSnapshot = useRef("");
  const visibleRef = useRef<HTMLInputElement>(null);
  const id = useId();

  const showMasked = hidden && !focused;

  const editingText =
    focused
      ? draft
      : numericValue !== null
        ? formatMoneyBR(numericValue, { hidden: false })
        : "";

  const displayValue = showMasked ? MASK_MONEY_BRL : editingText;

  const applyParsed = useCallback(
    (text: string): boolean => {
      const parsed = parseMoneyInput(text);
      if (parsed.kind === "empty") {
        setParseError(null);
        setInvalid(false);
        onNumericValueChange(null);
        return true;
      }
      if (parsed.kind === "invalid") {
        setParseError(MONEY_INVALID_MSG);
        setInvalid(true);
        return false;
      }
      setParseError(null);
      setInvalid(false);
      onNumericValueChange(parsed.value);
      return true;
    },
    [onNumericValueChange],
  );

  const validateCurrent = useCallback(() => {
    const text = focused ? draft : editingText;
    if (!text.trim()) {
      if (required) {
        setParseError("Campo obrigatório.");
        setInvalid(true);
        return;
      }
      setParseError(null);
      setInvalid(false);
      return;
    }
    applyParsed(text);
  }, [applyParsed, draft, editingText, focused, required]);

  useValidateOnFormEvent(visibleRef, validateCurrent);

  const handleFocus = useCallback(
    (e: React.FocusEvent<HTMLInputElement>) => {
      setFocused(true);
      const text =
        numericValue !== null
          ? formatMoneyBR(numericValue, { hidden: false })
          : "";
      focusSnapshot.current = text;
      setDraft(text);
      setParseError(null);
      setInvalid(false);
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
      applyParsed(draft);
      onBlur?.(e);
    },
    [applyParsed, draft, onBlur],
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const next = e.target.value;
      setDraft(next);
      const parsed = parseMoneyInput(next);
      if (parsed.kind === "ok") {
        setParseError(null);
        setInvalid(false);
        onNumericValueChange(parsed.value);
      } else if (parsed.kind === "empty") {
        setParseError(null);
        setInvalid(false);
        onNumericValueChange(null);
      } else {
        setParseError(MONEY_INVALID_MSG);
        setInvalid(true);
      }
    },
    [onNumericValueChange],
  );

  const hiddenSubmit =
    name !== undefined && !invalid
      ? numericValue !== null && numericValue !== undefined
        ? String(numericValue)
        : ""
      : null;

  const showRequiredEmpty =
    required && numericValue === null && !focused && !invalid;

  return (
    <>
      {name !== undefined && hiddenSubmit !== null ? (
        <input
          type="hidden"
          name={name}
          value={hiddenSubmit}
          disabled={disabled}
        />
      ) : null}
      <input
        {...rest}
        ref={visibleRef}
        id={rest.id ?? id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        disabled={disabled}
        readOnly={showMasked}
        required={required}
        data-financial-privacy-field="true"
        {...{ [FINANCIAL_PRIVACY_INVALID_ATTR]: invalid ? "true" : "false" }}
        aria-invalid={parseError || invalid ? true : undefined}
        aria-describedby={
          parseError ? `${rest.id ?? id}-money-err` : undefined
        }
        className={cn("tabular-nums", className)}
        value={showRequiredEmpty && showMasked ? "" : displayValue}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onKeyDown={(e) => {
          if (e.key === "Enter") validateCurrent();
        }}
        aria-label={showMasked ? "Valor oculto" : rest["aria-label"]}
      />
      {parseError ? (
        <p
          id={`${rest.id ?? id}-money-err`}
          className="text-xs text-critical mt-1"
          role="alert"
        >
          {parseError}
        </p>
      ) : null}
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

const PERCENT_INVALID_MSG =
  "Informe um percentual válido (ex.: 6,5 ou 12.125).";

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
  const [invalid, setInvalid] = useState(false);
  const focusSnapshot = useRef("");
  const visibleRef = useRef<HTMLInputElement>(null);

  const formatVisible = useCallback(
    (n: number | null) =>
      n === null
        ? ""
        : formatFinancialPercentEditable(n, maximumFractionDigits),
    [maximumFractionDigits],
  );

  const showMasked = hidden && !focused;
  const displayValue = showMasked
    ? "••%"
    : focused
      ? draft
      : formatVisible(numericValue);

  const applyParsed = useCallback(
    (text: string): boolean => {
      const parsed = parseFinancialPercentInput(text);
      if (parsed.kind === "empty") {
        setParseError(null);
        setInvalid(false);
        onNumericValueChange(null);
        return true;
      }
      if (parsed.kind === "invalid") {
        setParseError(PERCENT_INVALID_MSG);
        setInvalid(true);
        return false;
      }
      setParseError(null);
      setInvalid(false);
      onNumericValueChange(parsed.value);
      return true;
    },
    [onNumericValueChange],
  );

  const validateCurrent = useCallback(() => {
    const text = focused ? draft : formatVisible(numericValue);
    if (!text.trim()) {
      if (required) {
        setParseError("Campo obrigatório.");
        setInvalid(true);
        return;
      }
      setParseError(null);
      setInvalid(false);
      return;
    }
    const ok = applyParsed(text);
    if (!ok) setDraft(formatVisible(numericValue));
  }, [applyParsed, draft, focused, formatVisible, numericValue, required]);

  useValidateOnFormEvent(visibleRef, validateCurrent);

  const hiddenSubmit =
    name !== undefined && !invalid
      ? numericValue !== null && numericValue !== undefined
        ? String(numericValue)
        : ""
      : null;

  const showRequiredEmpty =
    required && numericValue === null && !focused && !invalid;

  return (
    <>
      {name !== undefined && hiddenSubmit !== null ? (
        <input
          type="hidden"
          name={name}
          value={hiddenSubmit}
          disabled={disabled}
        />
      ) : null}
      <input
        {...rest}
        ref={visibleRef}
        type="text"
        inputMode="decimal"
        disabled={disabled}
        readOnly={showMasked}
        required={required}
        data-financial-privacy-field="true"
        {...{ [FINANCIAL_PRIVACY_INVALID_ATTR]: invalid ? "true" : "false" }}
        aria-invalid={parseError || invalid ? true : undefined}
        aria-describedby={parseError ? `${rest.id}-pct-err` : undefined}
        className={cn("tabular-nums", className)}
        value={showRequiredEmpty && showMasked ? "" : displayValue}
        onFocus={(e) => {
          setFocused(true);
          const text = formatVisible(numericValue);
          focusSnapshot.current = text;
          setDraft(text);
          setParseError(null);
          setInvalid(false);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          if (draft.trim() === focusSnapshot.current.trim()) {
            onBlur?.(e);
            return;
          }
          const ok = applyParsed(draft);
          if (!ok) setDraft(formatVisible(numericValue));
          onBlur?.(e);
        }}
        onChange={(e) => {
          const next = e.target.value;
          setDraft(next);
          const parsed = parseFinancialPercentInput(next);
          if (parsed.kind === "ok") {
            setParseError(null);
            setInvalid(false);
            onNumericValueChange(parsed.value);
          } else if (parsed.kind === "empty") {
            setParseError(null);
            setInvalid(false);
            onNumericValueChange(null);
          } else {
            setParseError(PERCENT_INVALID_MSG);
            setInvalid(true);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") validateCurrent();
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