import { describe, expect, it } from "vitest";
import { commissionAmountOnClientPayment } from "@/lib/utils/commission-on-charge-payment";
import { shouldAutoUpdateUnpaidDisbursementAmount } from "@/lib/utils/partner-commission-rules";
import { isAutoFixedMonthlyCommissionCost } from "@/lib/utils/operation-cost-commission-mode";

describe("sync commission policy", () => {
  it("pré-ativação: não atualiza amount de pendente na sync (flag)", () => {
    expect(shouldAutoUpdateUnpaidDisbursementAmount(false)).toBe(false);
  });

  it("pós-ativação: atualiza pendente na sync", () => {
    expect(shouldAutoUpdateUnpaidDisbursementAmount(true)).toBe(true);
  });

  it("percentual pós-ativação: 2000 × 90% × 10%", () => {
    expect(
      commissionAmountOnClientPayment(2000, 10, null, {
        rulesV2Activated: true,
      }),
    ).toBe(180);
  });

  it("fixo mensal: valor integral do custo", () => {
    expect(
      isAutoFixedMonthlyCommissionCost({
        category: "comissoes",
        commissionPercent: null,
        amount: 350,
        commissionMode: "fixed_monthly",
      }),
    ).toBe(true);
  });
});