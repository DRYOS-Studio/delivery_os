import { describe, expect, it } from "vitest";
import { disbursementOperationCostLinkError } from "@/lib/db/validate-disbursement-operation-cost";

const OP = "11111111-1111-4111-8111-111111111111";
const PARTNER = "22222222-2222-4222-8222-222222222222";

describe("disbursementOperationCostLinkError", () => {
  it("aceita custo de comissão na mesma operação e parceiro", () => {
    expect(
      disbursementOperationCostLinkError({
        chargeOperationId: OP,
        disbursementPartnerId: PARTNER,
        costOperationId: OP,
        costPartnerId: PARTNER,
        costCategory: "comissoes",
      }),
    ).toBeNull();
  });

  it("rejeita operação diferente", () => {
    expect(
      disbursementOperationCostLinkError({
        chargeOperationId: OP,
        disbursementPartnerId: PARTNER,
        costOperationId: "33333333-3333-4333-8333-333333333333",
        costPartnerId: PARTNER,
        costCategory: "comissoes",
      }),
    ).toMatch(/operação/);
  });

  it("rejeita parceiro diferente", () => {
    expect(
      disbursementOperationCostLinkError({
        chargeOperationId: OP,
        disbursementPartnerId: PARTNER,
        costOperationId: OP,
        costPartnerId: "44444444-4444-4444-8444-444444444444",
        costCategory: "comissoes",
      }),
    ).toMatch(/Parceiro/);
  });
});