/** Atributo no input visível quando o texto não pôde ser parseado. */
export const FINANCIAL_PRIVACY_INVALID_ATTR = "data-financial-privacy-invalid";

export const FINANCIAL_PRIVACY_VALIDATE_EVENT = "financial-privacy-validate";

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

export function interceptFinancialPrivacyFormSubmit(
  e: React.FormEvent<HTMLFormElement>,
): boolean {
  if (!validateFinancialPrivacyFieldsInForm(e.currentTarget)) {
    e.preventDefault();
    return false;
  }
  return true;
}