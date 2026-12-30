import type { PartnerCommissionRulesContext } from "@/lib/utils/partner-commission-rules";
import { LEGACY_PARTNER_COMMISSION_REFERENCE_TAX_PCT } from "@/lib/utils/partner-commission-rules";
import { DEFAULT_PARTNER_COMMISSION_REFERENCE_TAX_PCT } from "@/lib/utils/partner-commission-reference-tax";

export const PARTNER_COMMISSION_CTX_LEGACY: PartnerCommissionRulesContext = {
  rulesV2Activated: false,
  referenceTaxPct: LEGACY_PARTNER_COMMISSION_REFERENCE_TAX_PCT,
};

export const PARTNER_COMMISSION_CTX_V2: PartnerCommissionRulesContext = {
  rulesV2Activated: true,
  referenceTaxPct: DEFAULT_PARTNER_COMMISSION_REFERENCE_TAX_PCT,
};