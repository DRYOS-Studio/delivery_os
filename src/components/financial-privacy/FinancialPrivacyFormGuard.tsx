"use client";

import { useEffect } from "react";
import {
  FINANCIAL_PRIVACY_SUBMIT_PENDING_ATTR,
  formHasFinancialPrivacyFields,
  formHasFinancialPrivacySubmitLock,
  validateFinancialPrivacyFieldsInForm,
} from "@/lib/financial-privacy/form-submit";

/** Bloqueia submit em capture phase; campos validam via evento síncrono no DOM. */
export function FinancialPrivacyFormGuard(): null {
  useEffect(() => {
    const onSubmitCapture = (e: Event): void => {
      const target = e.target;
      if (!(target instanceof HTMLFormElement)) return;
      const submitLock = formHasFinancialPrivacySubmitLock(target);
      const hasFinancialFields = formHasFinancialPrivacyFields(target);
      if (!submitLock && !hasFinancialFields) return;
      if (
        submitLock &&
        target.getAttribute(FINANCIAL_PRIVACY_SUBMIT_PENDING_ATTR) === "true"
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (
        hasFinancialFields &&
        !validateFinancialPrivacyFieldsInForm(target)
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (submitLock) {
        target.setAttribute(FINANCIAL_PRIVACY_SUBMIT_PENDING_ATTR, "true");
      }
    };
    document.addEventListener("submit", onSubmitCapture, true);
    return () => document.removeEventListener("submit", onSubmitCapture, true);
  }, []);
  return null;
}