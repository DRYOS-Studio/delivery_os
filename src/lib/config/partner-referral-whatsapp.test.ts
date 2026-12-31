import { afterEach, describe, expect, it } from "vitest";
import {
  getPartnerReferralWhatsAppUrl,
  PARTNER_REFERRAL_WHATSAPP_ENV,
} from "@/lib/config/partner-referral-whatsapp";

describe("getPartnerReferralWhatsAppUrl", () => {
  const env = process.env;

  afterEach(() => {
    process.env = { ...env };
  });

  it("retorna null sem variável configurada", () => {
    delete process.env[PARTNER_REFERRAL_WHATSAPP_ENV];
    expect(getPartnerReferralWhatsAppUrl()).toBeNull();
  });

  it("monta wa.me sem valores financeiros na mensagem", () => {
    process.env[PARTNER_REFERRAL_WHATSAPP_ENV] = "5511900000000";
    const url = getPartnerReferralWhatsAppUrl();
    expect(url).toContain("https://wa.me/5511900000000");
    expect(url).toContain(encodeURIComponent("indicar um cliente"));
    expect(decodeURIComponent(url ?? "")).not.toContain("R$");
  });
});