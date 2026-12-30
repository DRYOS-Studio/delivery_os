"use client";

import { FinancialPrivacyToggle } from "@/components/financial-privacy/FinancialPrivacyToggle";

/** Toggle de privacidade financeira na chrome mobile (header do shell). */
export function FinancialPrivacyAppChrome(): React.JSX.Element {
  return <FinancialPrivacyToggle size="sm" />;
}