"use client";

import { FinancialPrivacyToggle } from "@/components/financial-privacy/FinancialPrivacyToggle";

type Props = {
  placement: "sidebar" | "mobile";
};

export function FinancialPrivacyAppChrome({
  placement,
}: Props): React.JSX.Element {
  if (placement === "sidebar") {
    return (
      <div className="mb-3 flex items-center justify-end">
        <FinancialPrivacyToggle />
      </div>
    );
  }
  return <FinancialPrivacyToggle size="sm" />;
}