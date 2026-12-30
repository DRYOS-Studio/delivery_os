"use client";

import { useEffect } from "react";
import { validateFinancialPrivacyFieldsInForm } from "@/lib/financial-privacy/form-submit";

/** Bloqueia submit em capture phase; campos validam via evento síncrono no DOM. */
export function FinancialPrivacyFormGuard(): null {
  useEffect(() => {
    const onSubmitCapture = (e: Event): void => {
      const target = e.target;
      if (!(target instanceof HTMLFormElement)) return;
      if (!validateFinancialPrivacyFieldsInForm(target)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    document.addEventListener("submit", onSubmitCapture, true);
    return () => document.removeEventListener("submit", onSubmitCapture, true);
  }, []);
  return null;
}