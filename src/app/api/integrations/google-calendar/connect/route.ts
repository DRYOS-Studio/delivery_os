import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireProfile } from "@/lib/auth/server";
import { googleOAuthConfigured } from "@/lib/google-calendar/config";
import {
  buildGoogleAuthorizationUrl,
  OAUTH_STATE_COOKIE,
  signGoogleOAuthState,
} from "@/lib/google-calendar/oauth";
import { sanitizeOAuthReturnPath } from "@/lib/google-calendar/safe-return-path";

export async function GET(request: Request): Promise<NextResponse> {
  const profile = await requireProfile("/profile");
  if (!googleOAuthConfigured()) {
    return NextResponse.redirect(
      new URL("/profile?google_calendar=missing_env", request.url),
    );
  }

  const url = new URL(request.url);
  const safeReturn = sanitizeOAuthReturnPath(
    url.searchParams.get("returnTo"),
    "/profile",
  );

  const state = await signGoogleOAuthState({
    userId: profile.user.id,
    returnTo: safeReturn,
  });

  const cookieStore = await cookies();
  cookieStore.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });

  const authUrl = buildGoogleAuthorizationUrl(state);
  return NextResponse.redirect(authUrl);
}