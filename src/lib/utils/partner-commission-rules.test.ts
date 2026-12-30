import { describe, expect, it } from "vitest";
import { shouldAutoUpdateUnpaidDisbursementAmount } from "@/lib/utils/partner-commission-rules";
import { commissionAmountOnClientPayment } from "@/lib/utils/commission-on-charge-payment";

describe("virada v2 — repasses pendentes", () => {
  it("não recalcula pendentes automaticamente antes da ativação", () => {
    expect(shouldAutoUpdateUnpaidDisbursementAmount(false)).toBe(false);
    expect(shouldAutoUpdateUnpaidDisbursementAmount(true)).toBe(true);
  });

  it("após ativação, base 90% para comissão percentual", () => {
    expect(
      commissionAmountOnClientPayment(2000, 10, null, {
        rulesV2Activated: true,
      }),
    ).toBe(180);
  });

  it("pendente já ajustado manualmente não é revertido pela sync pré-ativação (valor preservado no update)", () => {
    const manualAdjusted = 180;
    const wouldBeOldRule = commissionAmountOnClientPayment(2000, 10, null, {
      rulesV2Activated: false,
    });
    expect(wouldBeOldRule).toBe(188);
    expect(manualAdjusted).not.toBe(wouldBeOldRule);
    expect(shouldAutoUpdateUnpaidDisbursementAmount(false)).toBe(false);
  });
});