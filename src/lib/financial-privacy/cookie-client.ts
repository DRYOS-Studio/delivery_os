import { FINANCIAL_VALUES_HIDDEN_COOKIE } from "@/lib/financial-privacy/constants";

export function readFinancialHiddenFromCookie(): boolean {
  if (typeof document === "undefined") return false;
  const match = document.cookie.match(
    new RegExp(`(?:^|; )${FINANCIAL_VALUES_HIDDEN_COOKIE}=([^;]*)`),
  );
  return match?.[1] === "1";
}