import {
  loadGoogleCalendarTokensForCurrentUser,
  loadGoogleCalendarTokensForUserId,
  updateGoogleCalendarAccessTokenForUser,
} from "@/lib/db/queries/google-calendar-integration";
import { refreshGoogleAccessToken } from "@/lib/google-calendar/oauth";

const EXPIRY_BUFFER_MS = 60_000;

async function ensureFreshAccessToken(
  tokens: NonNullable<
    Awaited<
      ReturnType<typeof loadGoogleCalendarTokensForCurrentUser>
    >
  >,
): Promise<{ accessToken: string; calendarId: string }> {
  const expiresAt = new Date(tokens.tokenExpiresAt).getTime();
  const now = Date.now();
  if (expiresAt - now > EXPIRY_BUFFER_MS) {
    return { accessToken: tokens.accessToken, calendarId: tokens.calendarId };
  }
  const refreshed = await refreshGoogleAccessToken(tokens.refreshToken);
  const nextExpiry = new Date(
    now + refreshed.expires_in * 1000,
  ).toISOString();
  await updateGoogleCalendarAccessTokenForUser({
    userId: tokens.userId,
    accessToken: refreshed.access_token,
    expiresAtIso: nextExpiry,
  });
  return {
    accessToken: refreshed.access_token,
    calendarId: tokens.calendarId,
  };
}

/** Agenda Home: somente calendário do usuário logado (via RLS). */
export async function getValidGoogleCalendarAccessTokenForCurrentUser(): Promise<{
  accessToken: string;
  calendarId: string;
} | null> {
  const tokens = await loadGoogleCalendarTokensForCurrentUser();
  if (!tokens) return null;
  return ensureFreshAccessToken(tokens);
}

/** Sync de reunião no calendário do criador. */
export async function getValidGoogleCalendarAccessTokenForUserId(
  userId: string,
): Promise<{ accessToken: string; calendarId: string } | null> {
  const tokens = await loadGoogleCalendarTokensForUserId(userId);
  if (!tokens) return null;
  return ensureFreshAccessToken(tokens);
}