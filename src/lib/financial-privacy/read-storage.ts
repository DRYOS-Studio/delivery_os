import {
  FINANCIAL_VALUES_HIDDEN_COOKIE,
  FINANCIAL_VALUES_HIDDEN_COOKIE_MAX_AGE_SEC,
  FINANCIAL_VALUES_HIDDEN_STORAGE_KEY,
} from "@/lib/financial-privacy/constants";

export function readFinancialHiddenFromStorage(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(FINANCIAL_VALUES_HIDDEN_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeFinancialHiddenToStorage(hidden: boolean): void {
  try {
    if (hidden) {
      window.localStorage.setItem(FINANCIAL_VALUES_HIDDEN_STORAGE_KEY, "1");
    } else {
      window.localStorage.removeItem(FINANCIAL_VALUES_HIDDEN_STORAGE_KEY);
    }
  } catch {
    /* quota / privado */
  }
}

export function writeFinancialHiddenCookie(hidden: boolean): void {
  if (typeof document === "undefined") return;
  const base = `path=/; max-age=${FINANCIAL_VALUES_HIDDEN_COOKIE_MAX_AGE_SEC}; samesite=lax`;
  if (hidden) {
    document.cookie = `${FINANCIAL_VALUES_HIDDEN_COOKIE}=1; ${base}`;
  } else {
    document.cookie = `${FINANCIAL_VALUES_HIDDEN_COOKIE}=; path=/; max-age=0; samesite=lax`;
  }
}

export function persistFinancialHiddenPreference(hidden: boolean): void {
  writeFinancialHiddenToStorage(hidden);
  writeFinancialHiddenCookie(hidden);
  if (typeof document !== "undefined") {
    if (hidden) {
      document.documentElement.dataset.financialValuesHidden = "true";
    } else {
      delete document.documentElement.dataset.financialValuesHidden;
    }
  }
}