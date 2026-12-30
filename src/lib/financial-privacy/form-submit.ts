/** Atributo no input visível quando o texto não pôde ser parseado. */
export const FINANCIAL_PRIVACY_INVALID_ATTR = "data-financial-privacy-invalid";

export const FINANCIAL_PRIVACY_VALIDATE_EVENT = "financial-privacy-validate";

export const FINANCIAL_PRIVACY_SUBMIT_PENDING_ATTR =
  "data-financial-privacy-submit-pending";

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

export function withFinancialPrivacySubmitPendingClear(
  form: HTMLFormElement,
  work: () => void | Promise<void>,
): void {
  void Promise.resolve(work()).finally(() => {
    clearFinancialPrivacyFormSubmitPending(form);
  });
}

export function interceptFinancialPrivacyFormSubmit(
  e: React.FormEvent<HTMLFormElement>,
): boolean {
  if (!validateFinancialPrivacyFieldsInForm(e.currentTarget)) {
    clearFinancialPrivacyFormSubmitPending(e.currentTarget);
    e.preventDefault();
    return false;
  }
  return true;
}