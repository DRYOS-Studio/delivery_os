import {
  FINANCIAL_VALUES_HIDDEN_COOKIE,
  FINANCIAL_VALUES_HIDDEN_COOKIE_MAX_AGE_SEC,
  FINANCIAL_VALUES_HIDDEN_STORAGE_KEY,
} from "@/lib/financial-privacy/constants";

/** Sincroniza localStorage → cookie + data-attribute antes da pintura do body. */
export function FinancialPrivacyInlineScript(): React.JSX.Element {
  const snippet = `
(function(){
  try {
    var storageKey = ${JSON.stringify(FINANCIAL_VALUES_HIDDEN_STORAGE_KEY)};
    var cookieName = ${JSON.stringify(FINANCIAL_VALUES_HIDDEN_COOKIE)};
    var maxAge = ${FINANCIAL_VALUES_HIDDEN_COOKIE_MAX_AGE_SEC};
    var hidden = localStorage.getItem(storageKey) === "1";
    var root = document.documentElement;
    if (hidden) {
      root.dataset.financialValuesHidden = "true";
    } else {
      delete root.dataset.financialValuesHidden;
    }
    var match = document.cookie.match(new RegExp("(?:^|; )" + cookieName + "=([^;]*)"));
    var cookieVal = match ? match[1] : "";
    if (hidden && cookieVal !== "1") {
      document.cookie = cookieName + "=1; path=/; max-age=" + maxAge + "; samesite=lax";
    } else if (!hidden && cookieVal === "1") {
      document.cookie = cookieName + "=; path=/; max-age=0; samesite=lax";
    }
  } catch (e) {}
})();`;
  return (
    <script
      // eslint-disable-next-line react/no-danger
      dangerouslySetInnerHTML={{ __html: snippet }}
    />
  );
}