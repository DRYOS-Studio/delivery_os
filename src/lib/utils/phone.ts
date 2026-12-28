/**
 * Normaliza telefone/WhatsApp para armazenamento E.164 e para participantId Zernio (só dígitos).
 */

const E164_RE = /^\+[1-9]\d{7,14}$/;

function digitsOnly(raw: string): string {
  return raw.replace(/\D/g, "");
}

/**
 * Aceita formatos BR comuns (+55, DDD, máscaras) e internacional com DDI explícito.
 * Retorna E.164 ou null se inválido/vazio.
 */
export function normalizePhoneToE164(
  input: string | null | undefined,
  defaultCountryCode = "55",
): string | null {
  if (input == null) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  let digits = digitsOnly(trimmed);
  if (!digits) return null;

  if (trimmed.startsWith("+")) {
    const e164 = `+${digits}`;
    return E164_RE.test(e164) ? e164 : null;
  }

  if (digits.startsWith("00")) {
    digits = digits.slice(2);
    const e164 = `+${digits}`;
    return E164_RE.test(e164) ? e164 : null;
  }

  if (defaultCountryCode === "55") {
    if (digits.startsWith("55") && digits.length >= 12 && digits.length <= 13) {
      const e164 = `+${digits}`;
      return E164_RE.test(e164) ? e164 : null;
    }
    if (digits.length === 10 || digits.length === 11) {
      const e164 = `+55${digits}`;
      return E164_RE.test(e164) ? e164 : null;
    }
  }

  if (digits.length >= 10 && digits.length <= 15) {
    const e164 = `+${digits}`;
    return E164_RE.test(e164) ? e164 : null;
  }

  return null;
}

export function isValidE164Phone(value: string): boolean {
  return E164_RE.test(value);
}

/** Zernio: participantId = dígitos com DDI, sem "+". */
export function e164ToZernioParticipantId(e164: string): string | null {
  if (!isValidE164Phone(e164)) return null;
  return e164.slice(1);
}

export function formatE164ForDisplay(e164: string): string {
  return e164;
}