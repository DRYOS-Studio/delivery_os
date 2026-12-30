import {
  FINANCIAL_VALUES_HIDDEN_COOKIE,
  FINANCIAL_VALUES_HIDDEN_COOKIE_MAX_AGE_SEC,
  FINANCIAL_VALUES_HIDDEN_STORAGE_KEY,
} from "@/lib/financial-privacy/constants";

/** Espelha cookie → localStorage antes da pintura (cookie é autoridade). */
export function FinancialPrivacyInlineScript(): React.JSX.Element {
  const snippet = `
(function(){
  try {
    var cookieName = ${JSON.stringify(FINANCIAL_VALUES_HIDDEN_COOKIE)};
    var storageKey = ${JSON.stringify(FINANCIAL_VALUES_HIDDEN_STORAGE_KEY)};
    var maxAge = ${FINANCIAL_VALUES_HIDDEN_COOKIE_MAX_AGE_SEC};
    var match = document.cookie.match(new RegExp("(?:^|; )" + cookieName + "=([^;]*)"));
    var hidden = match && match[1] === "1";
    try {
      if (hidden) localStorage.setItem(storageKey, "1");
      else localStorage.removeItem(storageKey);
    } catch (e) {}
  } catch (e) {}
})();`;
  return <script dangerouslySetInnerHTML={{ __html: snippet }} />;
}