"use client";

import { useEffect } from "react";
import {
  FINANCIAL_PRIVACY_INVALID_ATTR,
  FINANCIAL_PRIVACY_VALIDATE_EVENT,
} from "@/lib/financial-privacy/form-submit";

/** Bloqueia submit em capture phase; campos validam via evento síncrono no DOM. */
export function FinancialPrivacyFormGuard(): null {
  useEffect(() => {
    const onSubmitCapture = (e: Event): void => {
      const target = e.target;
      if (!(target instanceof HTMLFormElement)) return;
      const fields = target.querySelectorAll(
        '[data-financial-privacy-field="true"]',
      );
      for (const el of fields) {
        el.dispatchEvent(
          new CustomEvent(FINANCIAL_PRIVACY_VALIDATE_EVENT, {
            bubbles: false,
          }),
        );
      }
      if (
        target.querySelector(`[${FINANCIAL_PRIVACY_INVALID_ATTR}="true"]`) !==
        null
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    document.addEventListener("submit", onSubmitCapture, true);
    return () => document.removeEventListener("submit", onSubmitCapture, true);
  }, []);
  return null;
}