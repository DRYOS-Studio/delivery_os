import { describe, expect, it } from "vitest";
import {
  DRYOS_INTERNAL_CLIENT_SLUG,
  isDryosInternalFinancialClient,
} from "@/lib/client-financial/dryos-internal-client";
import { computeClientRecurringMargin } from "@/lib/client-financial/recurring-margin";
import type { OperationCostBreakdown } from "@/lib/db/queries/operation-costs";

describe("isDryosInternalFinancialClient", () => {
  it("só identifica interno pelo slug dryos", () => {
    expect(isDryosInternalFinancialClient(DRYOS_INTERNAL_CLIENT_SLUG)).toBe(true);
    expect(isDryosInternalFinancialClient("outro-cliente")).toBe(false);
  });

  it("cliente só com operações financeiras (is_delivery false) mantém margem", () => {
    expect(isDryosInternalFinancialClient("financeiro-apenas")).toBe(false);
    const empty: OperationCostBreakdown = {
      fixedCost: 0,
      categorySubtotals: {},
      adHocMonthly: 0,
      adHocOnceTotal: 0,
      adHocItems: [],
      allocations: [],
      allocationsTotal: 0,
      taxRatePct: 6,
      taxMonthlyAmount: 0,
      totalMonthly: 0,
      chargedRevenue: 1000,
    };
    const r = computeClientRecurringMargin({
      isInternalClient: isDryosInternalFinancialClient("financeiro-apenas"),
      ops: [{ mrr: 1000, taxRatePct: 6, breakdown: empty }],
    });
    expect(r.kind).toBe("ok");
  });
});