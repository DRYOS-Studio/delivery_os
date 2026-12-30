import type { BaseSyntheticEvent, FormEvent } from "react";
import type {
  FieldValues,
  SubmitErrorHandler,
  SubmitHandler,
  UseFormHandleSubmit,
} from "react-hook-form";

/** Atributo no input visível quando o texto não pôde ser parseado. */
export const FINANCIAL_PRIVACY_INVALID_ATTR = "data-financial-privacy-invalid";

export const FINANCIAL_PRIVACY_VALIDATE_EVENT = "financial-privacy-validate";

export const FINANCIAL_PRIVACY_SUBMIT_PENDING_ATTR =
  "data-financial-privacy-submit-pending";

/** Forms com este atributo participam do bloqueio de submit duplicado no guard. */
export const FINANCIAL_PRIVACY_SUBMIT_LOCK_ATTR =
  "data-financial-privacy-submit-lock";

export function financialPrivacySubmitLockFormProps(): Record<string, string> {
  return { [FINANCIAL_PRIVACY_SUBMIT_LOCK_ATTR]: "true" };
}

export function formHasFinancialPrivacySubmitLock(
  form: HTMLFormElement,
): boolean {
  return form.getAttribute(FINANCIAL_PRIVACY_SUBMIT_LOCK_ATTR) === "true";
}

function isEnabledFinancialPrivacyControl(el: Element): boolean {
  return (
    el instanceof HTMLInputElement &&
    el.getAttribute("data-financial-privacy-field") === "true" &&
    !el.disabled
  );
}

export function formHasInvalidFinancialPrivacyInputs(
  form: HTMLFormElement,
): boolean {
  for (const el of form.querySelectorAll(
    `[data-financial-privacy-field="true"]`,
  )) {
    if (!isEnabledFinancialPrivacyControl(el)) continue;
    if (el.getAttribute(FINANCIAL_PRIVACY_INVALID_ATTR) === "true") {
      return true;
    }
  }
  return false;
}

/** Dispara validação em todos os campos financeiros do form. Retorna false se inválido. */
export function validateFinancialPrivacyControl(el: Element | null): boolean {
  if (!el || !(el instanceof HTMLInputElement)) return true;
  if (!isEnabledFinancialPrivacyControl(el)) return true;
  el.dispatchEvent(
    new CustomEvent(FINANCIAL_PRIVACY_VALIDATE_EVENT, { bubbles: false }),
  );
  return el.getAttribute(FINANCIAL_PRIVACY_INVALID_ATTR) !== "true";
}

export function validateFinancialPrivacyFieldsInForm(
  form: HTMLFormElement,
): boolean {
  for (const el of form.querySelectorAll(
    `[data-financial-privacy-field="true"]`,
  )) {
    if (!isEnabledFinancialPrivacyControl(el)) continue;
    el.dispatchEvent(
      new CustomEvent(FINANCIAL_PRIVACY_VALIDATE_EVENT, { bubbles: false }),
    );
  }
  return !formHasInvalidFinancialPrivacyInputs(form);
}

export function formHasFinancialPrivacyFields(form: HTMLFormElement): boolean {
  return (
    form.querySelector(`[data-financial-privacy-field="true"]`) !== null
  );
}

export function clearFinancialPrivacyFormSubmitPending(
  form: HTMLFormElement,
): void {
  form.removeAttribute(FINANCIAL_PRIVACY_SUBMIT_PENDING_ATTR);
}

export async function withFinancialPrivacySubmitPendingClear(
  form: HTMLFormElement,
  work: () => void | Promise<void>,
): Promise<void> {
  try {
    await work();
  } finally {
    clearFinancialPrivacyFormSubmitPending(form);
  }
}

export function runFinancialPrivacySubmitWithPendingClear(
  form: HTMLFormElement,
  work: () => void | Promise<void>,
): void {
  void withFinancialPrivacySubmitPendingClear(form, work);
}

export function interceptFinancialPrivacyFormSubmit(
  e: FormEvent<HTMLFormElement>,
): boolean {
  const form = e.currentTarget;
  if (!validateFinancialPrivacyFieldsInForm(form)) {
    if (formHasFinancialPrivacySubmitLock(form)) {
      clearFinancialPrivacyFormSubmitPending(form);
    }
    e.preventDefault();
    return false;
  }
  return true;
}

export function bindFinancialPrivacyFormHandleSubmit<
  TFieldValues extends FieldValues,
  TTransformedValues extends FieldValues = TFieldValues,
>(
  handleSubmit: UseFormHandleSubmit<TFieldValues, TTransformedValues>,
  onValid: SubmitHandler<TTransformedValues>,
  onInvalid?: SubmitErrorHandler<TFieldValues>,
): (e: FormEvent<HTMLFormElement>) => void {
  return (e) => {
    const form = e.currentTarget;
    void withFinancialPrivacySubmitPendingClear(form, async () => {
      await handleSubmit(onValid, onInvalid)(e);
    });
  };
}

export function bindFinancialPrivacyBaseSyntheticSubmit<
  TFieldValues extends FieldValues,
  TTransformedValues extends FieldValues = TFieldValues,
>(
  handleSubmit: UseFormHandleSubmit<TFieldValues, TTransformedValues>,
  onValid: SubmitHandler<TTransformedValues>,
  onInvalid?: SubmitErrorHandler<TFieldValues>,
): (e?: BaseSyntheticEvent) => Promise<void> {
  return (e) => {
    const form = e?.currentTarget;
    if (!(form instanceof HTMLFormElement)) {
      return handleSubmit(onValid, onInvalid)(e);
    }
    return withFinancialPrivacySubmitPendingClear(form, async () => {
      await handleSubmit(onValid, onInvalid)(e);
    });
  };
}