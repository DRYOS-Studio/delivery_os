import type { SupabaseClient } from "@supabase/supabase-js";
import { type NextRequest, NextResponse } from "next/server";

const PROFILE_RETRY_MS = 80;

export type ProxyAuthIdentity = {
  userId: string | null;
  claimsError: unknown | null;
};

export async function resolveProxyIdentity(
  supabase: SupabaseClient,
): Promise<ProxyAuthIdentity> {
  try {
    const { data, error } = await supabase.auth.getClaims();
    const userId =
      !error && data?.claims?.sub ? String(data.claims.sub) : null;
    return { userId, claimsError: error ?? null };
  } catch (claimsThrown) {
    return { userId: null, claimsError: claimsThrown };
  }
}

export async function fetchProfileRole(
  supabase: SupabaseClient,
  userId: string,
): Promise<
  | { ok: true; role: string | null }
  | { ok: false; kind: "transient" | "persistent" }
> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data, error } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", userId)
      .maybeSingle();

    if (!error) {
      return { ok: true, role: data?.role ?? null };
    }

    if (attempt === 0) {
      await new Promise((r) => setTimeout(r, PROFILE_RETRY_MS));
      continue;
    }
    return { ok: false, kind: "persistent" };
  }
  return { ok: false, kind: "persistent" };
}

export function copySetCookies(
  target: NextResponse,
  source: NextResponse,
): NextResponse {
  for (const cookie of source.cookies.getAll()) {
    target.cookies.set(cookie.name, cookie.value);
  }
  return target;
}

const PROFILE_UNAVAILABLE_MESSAGE =
  "Não foi possível verificar permissões. Tente novamente em instantes.";

export function profileUnavailableResponse(
  request: NextRequest,
  sessionResponse: NextResponse,
): NextResponse {
  if (request.nextUrl.pathname.startsWith("/api")) {
    const json = NextResponse.json(
      { error: PROFILE_UNAVAILABLE_MESSAGE },
      { status: 503 },
    );
    return copySetCookies(json, sessionResponse);
  }

  const plain = new NextResponse(PROFILE_UNAVAILABLE_MESSAGE, {
    status: 503,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
  return copySetCookies(plain, sessionResponse);
}

/** Confirma sessão no Auth (revogação). Limpa só cookies locais se inválida. */
export async function clearLocalSessionIfAuthRejected(
  supabase: SupabaseClient,
): Promise<boolean> {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (!error && user) return true;
  await supabase.auth.signOut({ scope: "local" });
  return false;
}