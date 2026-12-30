"use client";

import type { ClientCustomFieldType } from "@/lib/validators/client-custom-field";
import type { ClientCustomFieldNativeValue } from "@/lib/validators/client-custom-field";
import { FinancialValue } from "@/components/financial-privacy/FinancialValue";

export function FinancialCustomFieldValue({
  fieldType,
  value,
}: {
  fieldType: ClientCustomFieldType;
  value: ClientCustomFieldNativeValue | null;
}): React.JSX.Element {
  if (value === null) return <>—</>;
  if (fieldType === "currency" && typeof value === "number") {
    return <FinancialValue kind="currency" value={value} />;
  }
  if (fieldType === "multi_select" && Array.isArray(value)) {
    return <>{value.join(", ")}</>;
  }
  return <>{String(value)}</>;
}