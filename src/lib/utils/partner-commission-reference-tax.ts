/** Alíquota de referência para base de comissão de parceiro (MRR/pago − % ref), independente do imposto real da operação. */
export const DEFAULT_PARTNER_COMMISSION_REFERENCE_TAX_PCT = 6;

const ENV_KEY = "PARTNER_COMMISSION_REFERENCE_TAX_PCT";

export function partnerCommissionReferenceTaxRatePct(): number {
  const raw = process.env[ENV_KEY];
  if (raw === undefined || String(raw).trim() === "") {
    return DEFAULT_PARTNER_COMMISSION_REFERENCE_TAX_PCT;
  }
  const n = Number(String(raw).replace(",", "."));
  if (!Number.isFinite(n) || n < 0 || n > 100) {
    return DEFAULT_PARTNER_COMMISSION_REFERENCE_TAX_PCT;
  }
  return n;
}