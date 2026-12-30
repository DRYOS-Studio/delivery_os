import {
  FINANCIAL_VALUES_HIDDEN_COOKIE,
  FINANCIAL_VALUES_HIDDEN_COOKIE_MAX_AGE_SEC,
  FINANCIAL_PRIVACY_BROADCAST_CHANNEL,
  FINANCIAL_VALUES_HIDDEN_STORAGE_KEY,
} from "@/lib/financial-privacy/constants";

function notifyFinancialPrivacyPeers(): void {
  if (typeof window === "undefined") return;
  try {
    const bc = new BroadcastChannel(FINANCIAL_PRIVACY_BROADCAST_CHANNEL);
    bc.postMessage({ t: Date.now() });
    bc.close();
  } catch {
    /* sem BroadcastChannel */
  }
}

export function readFinancialHiddenFromStorage(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return (
      window.localStorage.getItem(FINANCIAL_VALUES_HIDDEN_STORAGE_KEY) === "1"
    );
  } catch {
    return false;
  }
}

export function writeFinancialHiddenToStorage(hidden: boolean): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (hidden) {
      window.localStorage.setItem(FINANCIAL_VALUES_HIDDEN_STORAGE_KEY, "1");
    } else {
      window.localStorage.removeItem(FINANCIAL_VALUES_HIDDEN_STORAGE_KEY);
    }
    return true;
  } catch {
    return false;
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

/** Cookie é a fonte de verdade; localStorage é espelho opcional. */
export function persistFinancialHiddenPreference(hidden: boolean): void {
  writeFinancialHiddenCookie(hidden);
  writeFinancialHiddenToStorage(hidden);
  notifyFinancialPrivacyPeers();
}