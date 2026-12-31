/** Nome da variável no Amplify / ambiente (apenas dígitos E.164, ex.: 5511999999999). */
export const PARTNER_REFERRAL_WHATSAPP_ENV = "PARTNER_REFERRAL_WHATSAPP_E164";

const REFERRAL_MESSAGE =
  "Olá, sou parceiro da Dryos e quero indicar um cliente.";

/** URL wa.me para indicação; null quando a env não está configurada. */
export function getPartnerReferralWhatsAppUrl(): string | null {
  const raw = process.env[PARTNER_REFERRAL_WHATSAPP_ENV]?.trim();
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return null;
  const text = encodeURIComponent(REFERRAL_MESSAGE);
  return `https://wa.me/${digits}?text=${text}`;
}