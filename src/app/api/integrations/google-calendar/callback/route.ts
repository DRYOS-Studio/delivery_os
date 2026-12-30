import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createServer } from "@/lib/db/client";
import { upsertGoogleCalendarConnectionForUser } from "@/lib/db/queries/google-calendar-integration";
import { googleOAuthScopeString } from "@/lib/google-calendar/config";
import {
  exchangeGoogleAuthCode,
  OAUTH_STATE_COOKIE,
  resolveGoogleAccountEmailFromTokenResponse,
  verifyGoogleOAuthState,
} from "@/lib/google-calendar/oauth";
import { sanitizeOAuthReturnPath } from "@/lib/google-calendar/safe-return-path";
import { logRouteError } from "@/lib/utils/log-route-error";

export async function GET(request: Request): Promise<NextResponse> {
  const route = "/api/integrations/google-calendar/callback";
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const stateParam = url.searchParams.get("state");
  const cookieStore = await cookies();
  const stateCookie = cookieStore.get(OAUTH_STATE_COOKIE)?.value;

  const failRedirect = (reason: string) =>
    NextResponse.redirect(
      new URL(
        `/profile?google_calendar=${encodeURIComponent(reason)}`,
        request.url,
      ),
    );

  if (!code || !stateParam || !stateCookie || stateParam !== stateCookie) {
    return failRedirect("state_invalid");
  }

  const payload = await verifyGoogleOAuthState(stateCookie);
  cookieStore.delete(OAUTH_STATE_COOKIE);
  if (!payload) return failRedirect("state_expired");

  const supabase = await createServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.id !== payload.userId) {
    return failRedirect("unauthenticated");
  }

  try {
    const tokens = await exchangeGoogleAuthCode(code);
    if (!tokens.refresh_token) {
      return failRedirect("sem_refresh_token");
    }
    const email = await resolveGoogleAccountEmailFromTokenResponse(tokens);
    const expiresAt = new Date(
      Date.now() + tokens.expires_in * 1000,
    ).toISOString();
    await upsertGoogleCalendarConnectionForUser({
      userId: payload.userId,
      accountEmail: email,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresAtIso: expiresAt,
      calendarId: "primary",
      calendarSummary: "primary",
    });
    const dest = sanitizeOAuthReturnPath(payload.returnTo, "/profile");
    const redirectUrl = new URL(dest, request.url);
    redirectUrl.searchParams.set("google_calendar", "connected");
    redirectUrl.searchParams.set(
      "google_calendar_scopes",
      googleOAuthScopeString(),
    );
    return NextResponse.redirect(redirectUrl);
  } catch (e) {
    logRouteError(route, e, { phase: "callback" });
    return failRedirect("oauth_error");
  }
}