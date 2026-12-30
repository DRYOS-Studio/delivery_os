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
import {
  assessMoneyFieldText,
  assessPercentFieldText,
  fieldValidityIsBlocking,
} from "@/lib/financial-privacy/field-validity";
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
  "value" | "onChange" | "type" | "name" | "required"
>;

type Props = BaseInputProps & {
  name?: string;
  numericValue: number | null;
  onNumericValueChange: (next: number | null) => void;
  required?: boolean;
};

const MONEY_INVALID_MSG =
  "Informe um valor monetário válido (ex.: 1.234,56 ou 8500).";

const REQUIRED_MSG = "Campo obrigatório.";

function syncInvalidAttr(el: HTMLInputElement | null, blocking: boolean): void {
  if (!el) return;
  el.setAttribute(
    FINANCIAL_PRIVACY_INVALID_ATTR,
    blocking ? "true" : "false",
  );
}

function useSyncValidateOnFormEvent(
  ref: React.RefObject<HTMLInputElement | null>,
  validateSync: () => void,
): void {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const handler = () => validateSync();
    el.addEventListener(FINANCIAL_PRIVACY_VALIDATE_EVENT, handler);
    return () => el.removeEventListener(FINANCIAL_PRIVACY_VALIDATE_EVENT, handler);
  }, [ref, validateSync]);
}

export function FinancialPrivacyMoneyInput({
  numericValue,
  onNumericValueChange,
  name,
  className,
  onFocus,
  onBlur,
  disabled,
  required = false,
  ...rest
}: Props): React.JSX.Element {
  const financialHidden = useFinancialValuesHidden();
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState("");
  const [parseError, setParseError] = useState<string | null>(null);
  const [blocking, setBlocking] = useState(false);
  const focusSnapshot = useRef("");
  const userEditedRef = useRef(false);
  const visibleRef = useRef<HTMLInputElement>(null);
  const id = useId();

  const showMasked = financialHidden && !focused;

  const formattedValue =
    numericValue !== null ? formatMoneyBR(numericValue, { hidden: false }) : "";

  const displayValue = showMasked
    ? MASK_MONEY_BRL
    : focused
      ? draft
      : blocking
        ? draft
        : formattedValue;

  const currentText = useCallback((): string => {
    if (focused) return draft;
    if (blocking) return draft;
    if (!userEditedRef.current) return formattedValue;
    return draft;
  }, [blocking, draft, focused, formattedValue]);

  const validateSync = useCallback(() => {
    const el = visibleRef.current;
    if (!userEditedRef.current && !blocking) {
      const emptyRequired = required && numericValue === null;
      syncInvalidAttr(el, emptyRequired);
      if (emptyRequired) {
        setParseError(REQUIRED_MSG);
        setBlocking(true);
      }
      return;
    }
    const text = currentText();
    const v = assessMoneyFieldText(text, required);
    const isBlocking = fieldValidityIsBlocking(v);
    syncInvalidAttr(el, isBlocking);
    if (v.status === "invalid") {
      setParseError(MONEY_INVALID_MSG);
      setBlocking(true);
    } else if (v.status === "empty") {
      setParseError(REQUIRED_MSG);
      setBlocking(true);
    } else if (!isBlocking) {
      setParseError(null);
      setBlocking(false);
    }
  }, [blocking, currentText, numericValue, required]);

  useSyncValidateOnFormEvent(visibleRef, validateSync);

  const commitBlur = useCallback(
    (text: string): void => {
      const parsed = parseMoneyInput(text);
      if (parsed.kind === "ok") {
        setParseError(null);
        setBlocking(false);
        syncInvalidAttr(visibleRef.current, false);
        onNumericValueChange(parsed.value);
        userEditedRef.current = false;
        return;
      }
      if (parsed.kind === "empty") {
        setParseError(required ? REQUIRED_MSG : null);
        setBlocking(required);
        syncInvalidAttr(visibleRef.current, required);
        onNumericValueChange(null);
        userEditedRef.current = false;
        return;
      }
      setParseError(MONEY_INVALID_MSG);
      setBlocking(true);
      syncInvalidAttr(visibleRef.current, true);
    },
    [onNumericValueChange, required],
  );

  const handleFocus = useCallback(
    (e: React.FocusEvent<HTMLInputElement>) => {
      setFocused(true);
      const text = blocking ? draft : formattedValue;
      focusSnapshot.current = text;
      setDraft(text);
      onFocus?.(e);
    },
    [blocking, draft, formattedValue, onFocus],
  );

  const handleBlur = useCallback(
    (e: React.FocusEvent<HTMLInputElement>) => {
      setFocused(false);
      if (draft.trim() === focusSnapshot.current.trim()) {
        onBlur?.(e);
        return;
      }
      commitBlur(draft);
      onBlur?.(e);
    },
    [commitBlur, draft, onBlur],
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const next = e.target.value;
      userEditedRef.current = true;
      setDraft(next);
      const parsed = parseMoneyInput(next);
      if (parsed.kind === "ok") {
        setParseError(null);
        setBlocking(false);
        syncInvalidAttr(visibleRef.current, false);
        onNumericValueChange(parsed.value);
      } else if (parsed.kind === "empty") {
        setParseError(required ? REQUIRED_MSG : null);
        setBlocking(required);
        syncInvalidAttr(visibleRef.current, required);
        onNumericValueChange(null);
      } else {
        setParseError(MONEY_INVALID_MSG);
        setBlocking(true);
        syncInvalidAttr(visibleRef.current, true);
      }
    },
    [onNumericValueChange, required],
  );

  const hiddenSubmit =
    name !== undefined && !blocking
      ? numericValue !== null && numericValue !== undefined
        ? String(numericValue)
        : ""
      : null;

  const maskedRequiredEmpty =
    showMasked && required && numericValue === null && !blocking;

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
        data-financial-privacy-field="true"
        data-financial-privacy-required={required ? "true" : "false"}
        {...{ [FINANCIAL_PRIVACY_INVALID_ATTR]: blocking ? "true" : "false" }}
        aria-invalid={parseError || blocking ? true : undefined}
        aria-required={required || undefined}
        aria-describedby={
          parseError ? `${rest.id ?? id}-money-err` : undefined
        }
        className={cn("tabular-nums", className)}
        value={maskedRequiredEmpty ? "" : displayValue}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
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
  required = false,
  ...rest
}: PercentProps): React.JSX.Element {
  const financialHidden = useFinancialValuesHidden();
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState("");
  const [parseError, setParseError] = useState<string | null>(null);
  const [blocking, setBlocking] = useState(false);
  const focusSnapshot = useRef("");
  const userEditedRef = useRef(false);
  const visibleRef = useRef<HTMLInputElement>(null);

  const formatVisible = useCallback(
    (n: number | null) =>
      n === null
        ? ""
        : formatFinancialPercentEditable(n, maximumFractionDigits),
    [maximumFractionDigits],
  );

  const formattedValue = formatVisible(numericValue);

  const showMasked = financialHidden && !focused;

  const displayValue = showMasked
    ? "••%"
    : focused
      ? draft
      : blocking
        ? draft
        : formattedValue;

  const currentText = useCallback((): string => {
    if (focused) return draft;
    if (blocking) return draft;
    if (!userEditedRef.current) return formattedValue;
    return draft;
  }, [blocking, draft, focused, formattedValue]);

  const validateSync = useCallback(() => {
    const el = visibleRef.current;
    if (!userEditedRef.current && !blocking) {
      const emptyRequired = required && numericValue === null;
      syncInvalidAttr(el, emptyRequired);
      if (emptyRequired) {
        setParseError(REQUIRED_MSG);
        setBlocking(true);
      }
      return;
    }
    const text = currentText();
    const v = assessPercentFieldText(text, required);
    const isBlocking = fieldValidityIsBlocking(v);
    syncInvalidAttr(el, isBlocking);
    if (v.status === "invalid") {
      setParseError(PERCENT_INVALID_MSG);
      setBlocking(true);
    } else if (v.status === "empty") {
      setParseError(REQUIRED_MSG);
      setBlocking(true);
    } else if (!isBlocking) {
      setParseError(null);
      setBlocking(false);
    }
  }, [blocking, currentText, numericValue, required]);

  useSyncValidateOnFormEvent(visibleRef, validateSync);

  const commitBlur = useCallback(
    (text: string): void => {
      const parsed = parseFinancialPercentInput(text);
      if (parsed.kind === "ok") {
        setParseError(null);
        setBlocking(false);
        syncInvalidAttr(visibleRef.current, false);
        onNumericValueChange(parsed.value);
        userEditedRef.current = false;
        return;
      }
      if (parsed.kind === "empty") {
        setParseError(required ? REQUIRED_MSG : null);
        setBlocking(required);
        syncInvalidAttr(visibleRef.current, required);
        onNumericValueChange(null);
        userEditedRef.current = false;
        return;
      }
      setParseError(PERCENT_INVALID_MSG);
      setBlocking(true);
      syncInvalidAttr(visibleRef.current, true);
    },
    [onNumericValueChange, required],
  );

  const hiddenSubmit =
    name !== undefined && !blocking
      ? numericValue !== null && numericValue !== undefined
        ? String(numericValue)
        : ""
      : null;

  const maskedRequiredEmpty =
    showMasked && required && numericValue === null && !blocking;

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
        data-financial-privacy-field="true"
        data-financial-privacy-required={required ? "true" : "false"}
        {...{ [FINANCIAL_PRIVACY_INVALID_ATTR]: blocking ? "true" : "false" }}
        aria-invalid={parseError || blocking ? true : undefined}
        aria-required={required || undefined}
        aria-describedby={parseError ? `${rest.id}-pct-err` : undefined}
        className={cn("tabular-nums", className)}
        value={maskedRequiredEmpty ? "" : displayValue}
        onFocus={(e) => {
          setFocused(true);
          const text = blocking ? draft : formattedValue;
          focusSnapshot.current = text;
          setDraft(text);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          if (draft.trim() === focusSnapshot.current.trim()) {
            onBlur?.(e);
            return;
          }
          commitBlur(draft);
          onBlur?.(e);
        }}
        onChange={(e) => {
          const next = e.target.value;
          userEditedRef.current = true;
          setDraft(next);
          const parsed = parseFinancialPercentInput(next);
          if (parsed.kind === "ok") {
            setParseError(null);
            setBlocking(false);
            syncInvalidAttr(visibleRef.current, false);
            onNumericValueChange(parsed.value);
          } else if (parsed.kind === "empty") {
            setParseError(required ? REQUIRED_MSG : null);
            setBlocking(required);
            syncInvalidAttr(visibleRef.current, required);
            onNumericValueChange(null);
          } else {
            setParseError(PERCENT_INVALID_MSG);
            setBlocking(true);
            syncInvalidAttr(visibleRef.current, true);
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