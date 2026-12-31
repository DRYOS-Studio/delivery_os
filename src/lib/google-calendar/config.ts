/**
 * Escopos mínimos para: conectar, escolher calendário (calendarList),
 * ler eventos próprios na agenda Home (events list no calendário escolhido)
 * e criar/atualizar/cancelar eventos de reunião (+ Meet via conferenceData).
 *
 * - openid + email: identidade na callback (id_token), sem userinfo.
 * - calendar.events: CRUD de eventos no calendário do usuário.
 * - calendar.calendarlist.readonly: picker de calendário de destino.
 */
export const GOOGLE_OAUTH_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
] as const;

export function googleOAuthScopeString(): string {
  return GOOGLE_OAUTH_SCOPES.join(" ");
}

/** @deprecated use googleOAuthScopeString — mantido para imports legados em testes. */
export const GOOGLE_CALENDAR_SCOPE = googleOAuthScopeString();

export const GOOGLE_CALENDAR_TIMEZONE = "America/Sao_Paulo";

export const GOOGLE_OAUTH_AUTH_URL =
  "https://accounts.google.com/o/oauth2/v2/auth";

export const GOOGLE_OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";

export const GOOGLE_OAUTH_REVOKE_URL = "https://oauth2.googleapis.com/revoke";

export const GOOGLE_CALENDAR_API_BASE =
  "https://www.googleapis.com/calendar/v3";

/** Teto por chamada HTTP ao Google (a função no Amplify morre em 60 s). */
export const GOOGLE_API_TIMEOUT_MS = 10_000;

export function googleOAuthConfigured(): boolean {
  return (
    Boolean(process.env.GOOGLE_CLIENT_ID?.trim()) &&
    Boolean(process.env.GOOGLE_CLIENT_SECRET?.trim())
  );
}

export function googleOAuthRedirectUri(): string {
  const explicit = process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim();
  if (explicit) return explicit;
  const app =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
  return `${app.replace(/\/$/, "")}/api/integrations/google-calendar/callback`;
}