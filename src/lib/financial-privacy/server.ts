import { cookies } from "next/headers";
import { cache } from "react";
import { FINANCIAL_VALUES_HIDDEN_COOKIE } from "@/lib/financial-privacy/constants";

export const getServerFinancialValuesHidden = cache(
  async (): Promise<boolean> => {
    const jar = await cookies();
    return jar.get(FINANCIAL_VALUES_HIDDEN_COOKIE)?.value === "1";
  },
);