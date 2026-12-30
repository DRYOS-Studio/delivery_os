/** Atributo no input visível quando o texto não pôde ser parseado. */
export const FINANCIAL_PRIVACY_INVALID_ATTR = "data-financial-privacy-invalid";

export const FINANCIAL_PRIVACY_VALIDATE_EVENT = "financial-privacy-validate";

export function formHasInvalidFinancialPrivacyInputs(
  form: HTMLFormElement,
): boolean {
  return (
    form.querySelector(`[${FINANCIAL_PRIVACY_INVALID_ATTR}="true"]`) !== null
  );
}

/** Dispara validação em todos os campos financeiros do form. Retorna false se inválido. */
export function validateFinancialPrivacyFieldsInForm(
  form: HTMLFormElement,
): boolean {
  for (const el of form.querySelectorAll(
    `[data-financial-privacy-field="true"]`,
  )) {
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