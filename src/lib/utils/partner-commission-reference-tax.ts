/** Alíquota de referência após virada v2 (base = recebido − % ref). Imposto real da operação não entra aqui. */
export const DEFAULT_PARTNER_COMMISSION_REFERENCE_TAX_PCT = 10;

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