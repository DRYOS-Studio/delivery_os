/** Cabeçalho configurado no webhook ZapSign (valor = ZAPSIGN_WEBHOOK_SECRET). */
export const ZAPSIGN_WEBHOOK_HEADER = "x-deliveryos-zapsign-secret";

export const ZAPSIGN_MAX_PDF_BYTES = 10 * 1024 * 1024;

export const ZAPSIGN_SIGN_DEADLINE_DAYS = 7;

/** Prazo exato 7×24h a partir do envio (não dias de calendário). */
export const ZAPSIGN_SIGN_DEADLINE_MS = ZAPSIGN_SIGN_DEADLINE_DAYS * 24 * 60 * 60 * 1000;

export function zapsignSignDeadlineIso(from: Date = new Date()): string {
  return new Date(from.getTime() + ZAPSIGN_SIGN_DEADLINE_MS).toISOString();
}

export const DRYOS_SIGNER_PERSON_NAME = "Rafael";

export const CONFERENCE_ASSIGNEE_PERSON_NAME = "Jon Edwards";

export type ZapsignRuntimeEnv = "sandbox" | "production";

export function getZapsignRuntimeEnv(): ZapsignRuntimeEnv {
  const raw = (process.env.ZAPSIGN_ENV ?? "sandbox").trim().toLowerCase();
  return raw === "production" ? "production" : "sandbox";
}

export function getZapsignApiBaseUrl(): string {
  const override = process.env.ZAPSIGN_API_BASE_URL?.trim();
  if (override) return override.replace(/\/$/, "");
  return getZapsignRuntimeEnv() === "production"
    ? "https://api.zapsign.com.br/api/v1"
    : "https://sandbox.api.zapsign.com.br/api/v1";
}

export function getZapsignApiToken(): string | undefined {
  const t = process.env.ZAPSIGN_API_TOKEN?.trim();
  return t || undefined;
}

export function isZapsignAutoSendSignerEmailsEnabled(): boolean {
  return process.env.ZAPSIGN_AUTO_SEND_SIGNER_EMAILS === "true";
}

export function zapsignSignerEmailsDisabled(): boolean {
  return !isZapsignAutoSendSignerEmailsEnabled();
}