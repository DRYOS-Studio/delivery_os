import { describe, expect, it } from "vitest";
import { commissionAmountOnClientPayment } from "@/lib/utils/commission-on-charge-payment";
import { shouldAutoUpdateUnpaidDisbursementAmount } from "@/lib/utils/partner-commission-rules";
import { isAutoFixedMonthlyCommissionCost } from "@/lib/utils/operation-cost-commission-mode";
import { PARTNER_COMMISSION_CTX_V2 } from "@/lib/utils/partner-commission-test-context";
import {
  pickFixedCommissionDisbursement,
  type ExistingDisbursementRow,
} from "@/lib/utils/sync-commission-disbursement-match";

describe("sync commission policy", () => {
  it("pré-ativação: não atualiza amount de pendente na sync (flag)", () => {
    expect(shouldAutoUpdateUnpaidDisbursementAmount(false)).toBe(false);
  });

  it("pós-ativação: atualiza pendente na sync", () => {
    expect(shouldAutoUpdateUnpaidDisbursementAmount(true)).toBe(true);
  });

  it("percentual pós-ativação: 2000 × 90% × 10%", () => {
    expect(
      commissionAmountOnClientPayment(2000, 10, null, PARTNER_COMMISSION_CTX_V2),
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

describe("pickFixedCommissionDisbursement", () => {
  const chargeId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const costId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const partnerId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

  it("ignora repasse pago na cobrança e usa pendente do mesmo custo no mês", () => {
    const paid: ExistingDisbursementRow = {
      id: "a",
      operation_cost_id: costId,
      referral_partner_id: partnerId,
      paid_at: "2026-01-10",
    };
    const pending: ExistingDisbursementRow = {
      id: "b",
      operation_cost_id: costId,
      referral_partner_id: partnerId,
      paid_at: null,
    };
    const byCostOnCharge = new Map([[costId, paid]]);
    const fixedByCostMonth = new Map([[costId, pending]]);
    const pick = pickFixedCommissionDisbursement(
      costId,
      partnerId,
      chargeId,
      byCostOnCharge,
      new Map(),
      fixedByCostMonth,
    );
    expect(pick?.id).toBe("b");
  });

  it("não reutiliza repasse do mês em outra cobrança com pago sem vínculo na cobrança", () => {
    const costId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const partnerId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    const chargeId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const paidUnlinked: ExistingDisbursementRow = {
      id: "paid-legacy",
      operation_cost_id: null,
      referral_partner_id: partnerId,
      paid_at: "2026-01-10",
    };
    const otherChargePending: ExistingDisbursementRow = {
      id: "other",
      operation_cost_id: costId,
      referral_partner_id: partnerId,
      paid_at: null,
      client_charge_id: "other-charge",
    };
    const pick = pickFixedCommissionDisbursement(
      costId,
      partnerId,
      chargeId,
      new Map(),
      new Map([[partnerId, paidUnlinked]]),
      new Map([[costId, otherChargePending]]),
    );
    expect(pick?.id).toBe("paid-legacy");
  });
});