import { decodeJwt } from "jose";
import { SignJWT, jwtVerify } from "jose";
import {
  GOOGLE_API_TIMEOUT_MS,
  GOOGLE_OAUTH_AUTH_URL,
  GOOGLE_OAUTH_REVOKE_URL,
  GOOGLE_OAUTH_TOKEN_URL,
  googleOAuthRedirectUri,
  googleOAuthScopeString,
} from "@/lib/google-calendar/config";
import { sanitizeOAuthReturnPath } from "@/lib/google-calendar/safe-return-path";

const OAUTH_STATE_COOKIE = "google_calendar_oauth_state";
const STATE_TTL_SEC = 600;

function oauthStateSecret(): Uint8Array {
  const key = process.env.GOOGLE_OAUTH_STATE_SECRET?.trim();
  if (process.env.NODE_ENV === "production" && !key) {
    throw new Error("GOOGLE_OAUTH_STATE_SECRET é obrigatório em produção.");
  }
  if (key) return new TextEncoder().encode(key);
  const fallback = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!fallback) {
    throw new Error("Missing GOOGLE_OAUTH_STATE_SECRET or SUPABASE_SECRET_KEY");
  }
  return new TextEncoder().encode(fallback);
}

export type GoogleOAuthStatePayload = {
  userId: string;
  returnTo: string;
};

export async function signGoogleOAuthState(
  payload: GoogleOAuthStatePayload,
): Promise<string> {
  const returnTo = sanitizeOAuthReturnPath(payload.returnTo);
  return new SignJWT({ userId: payload.userId, returnTo })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${STATE_TTL_SEC}s`)
    .sign(oauthStateSecret());
}

export async function verifyGoogleOAuthState(
  token: string,
): Promise<GoogleOAuthStatePayload | null> {
  try {
    const { payload } = await jwtVerify(token, oauthStateSecret());
    const userId = typeof payload.userId === "string" ? payload.userId : "";
    const returnTo = sanitizeOAuthReturnPath(
      typeof payload.returnTo === "string" ? payload.returnTo : undefined,
    );
    if (!userId) return null;
    return { userId, returnTo };
  } catch {
    return null;
  }
}

export function buildGoogleAuthorizationUrl(state: string): string {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId) {
    throw new Error("GOOGLE_CLIENT_ID não configurado.");
  }
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: googleOAuthRedirectUri(),
    response_type: "code",
    scope: googleOAuthScopeString(),
    access_type: "offline",
    prompt: "consent",
    state,
  });
  return `${GOOGLE_OAUTH_AUTH_URL}?${params.toString()}`;
}

export { OAUTH_STATE_COOKIE };

export type GoogleTokenResponse = {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
  token_type?: string;
  id_token?: string;
};

export async function exchangeGoogleAuthCode(
  code: string,
): Promise<GoogleTokenResponse> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error("Credenciais Google OAuth ausentes.");
  }
  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: googleOAuthRedirectUri(),
    grant_type: "authorization_code",
  });
  const res = await fetch(GOOGLE_OAUTH_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(GOOGLE_API_TIMEOUT_MS),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `Google token exchange falhou: ${res.status} ${text.slice(0, 200)}`,
    );
  }
  return (await res.json()) as GoogleTokenResponse;
}

export async function refreshGoogleAccessToken(
  refreshToken: string,
): Promise<GoogleTokenResponse> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error("Credenciais Google OAuth ausentes.");
  }
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });
  const res = await fetch(GOOGLE_OAUTH_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(GOOGLE_API_TIMEOUT_MS),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Google refresh falhou: ${res.status} ${text.slice(0, 200)}`);
  }
  return (await res.json()) as GoogleTokenResponse;
}

export function parseGoogleEmailFromIdToken(idToken: string): string {
  const claims = decodeJwt(idToken);
  const email =
    (typeof claims.email === "string" ? claims.email : "") ||
    (typeof claims.sub === "string" ? claims.sub : "");
  if (!email.trim() || !email.includes("@")) {
    throw new Error("id_token Google sem e-mail.");
  }
  return email.trim();
}

export async function resolveGoogleAccountEmailFromTokenResponse(
  tokens: GoogleTokenResponse,
): Promise<string> {
  if (tokens.id_token?.trim()) {
    return parseGoogleEmailFromIdToken(tokens.id_token.trim());
  }
  throw new Error(
    "Resposta OAuth sem id_token; reconecte com escopos openid e email.",
  );
}

export async function revokeGoogleOAuthToken(token: string): Promise<void> {
  const body = new URLSearchParams({ token });
  const res = await fetch(GOOGLE_OAUTH_REVOKE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(GOOGLE_API_TIMEOUT_MS),
  });
  if (!res.ok && res.status !== 400) {
    const text = await res.text();
    throw new Error(
      `Google revoke falhou: ${res.status} ${text.slice(0, 200)}`,
    );
  }
}