/** Alíquota de referência antes da virada atômica (comportamento legado em produção). */
export const LEGACY_PARTNER_COMMISSION_REFERENCE_TAX_PCT = 6;

export const PARTNER_COMMISSION_SETTINGS_KEY = "partner_commission_rules_v2";

export type PartnerCommissionRulesSettings = {
  activated_at: string | null;
};

export function partnerCommissionReferenceTaxPctForActivated(
  rulesV2Activated: boolean,
  configuredPct: number,
): number {
  if (!rulesV2Activated) {
    return LEGACY_PARTNER_COMMISSION_REFERENCE_TAX_PCT;
  }
  return configuredPct;
}

/** Repasse % pendente: só recalcula valor automaticamente após a virada. */
export function shouldAutoUpdateUnpaidDisbursementAmount(
  rulesV2Activated: boolean,
): boolean {
  return rulesV2Activated;
}