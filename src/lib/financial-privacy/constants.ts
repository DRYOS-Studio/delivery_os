/** localStorage — fonte de verdade da preferência no navegador. */
export const FINANCIAL_VALUES_HIDDEN_STORAGE_KEY =
  "dryos-financial-values-hidden";

/** Cookie espelho para SSR alinhado à preferência (não é perfil no banco). */
export const FINANCIAL_VALUES_HIDDEN_COOKIE = "dryos_fvh";

export const FINANCIAL_VALUES_HIDDEN_COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 400;

/** Máscara com largura estável para moeda BRL. */
export const MASK_MONEY_BRL = "R$ •••••";

/** Máscara para percentuais financeiros (margem, comissão, meta…). */
export const MASK_FINANCIAL_PERCENT = "••%";

/** Fallback de sync entre abas quando storage event não dispara. */
export const FINANCIAL_PRIVACY_BROADCAST_CHANNEL = "dryos-financial-privacy";