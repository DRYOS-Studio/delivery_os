import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_PARTNER_COMMISSION_REFERENCE_TAX_PCT,
  partnerCommissionReferenceTaxRatePct,
} from "@/lib/utils/partner-commission-reference-tax";

describe("partnerCommissionReferenceTaxRatePct", () => {
  const env = process.env.PARTNER_COMMISSION_REFERENCE_TAX_PCT;

  afterEach(() => {
    if (env === undefined) {
      delete process.env.PARTNER_COMMISSION_REFERENCE_TAX_PCT;
    } else {
      process.env.PARTNER_COMMISSION_REFERENCE_TAX_PCT = env;
    }
  });

  it("default 10% sem env", () => {
    delete process.env.PARTNER_COMMISSION_REFERENCE_TAX_PCT;
    expect(partnerCommissionReferenceTaxRatePct()).toBe(
      DEFAULT_PARTNER_COMMISSION_REFERENCE_TAX_PCT,
    );
  });

  it("lê override de env", () => {
    process.env.PARTNER_COMMISSION_REFERENCE_TAX_PCT = "7.5";
    expect(partnerCommissionReferenceTaxRatePct()).toBe(7.5);
  });
});