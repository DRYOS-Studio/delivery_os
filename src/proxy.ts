import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { isPublicPath } from "@/lib/auth/public-paths";

function requiredEnv(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`Missing required env var: ${key}`);
  return value;
}

/** Rede por request no proxy (referência para medição — ver PR 3a). */
export const PROXY_NETWORK_AUTH_CALLS_BEFORE_GETCLAIMS = {
  /** `auth.getUser()` → GET /auth/v1/user em toda navegação com sessão. */
  getUser: 1,
  /** `profiles` role lookup (PostgREST). */
  profiles: 1,
} as const;

/** Com JWT assimétrico (ES256): sem ida a /user em token válido não expirado. */
export const PROXY_NETWORK_AUTH_CALLS_AFTER_GETCLAIMS_ES256 = {
  /** getClaims: sessão local + verify JWT; JWKS amortizado em memória. */
  authUserEndpoint: 0,
  /** Refresh só quando access token perto do vencimento (igual ao fluxo anterior via sessão). */
  authTokenRefresh: "conditional" as const,
  profiles: 1,
} as const;

async function failClosedProfileError(
  supabase: ReturnType<typeof createServerClient>,
  request: NextRequest,
): Promise<NextResponse> {
  await supabase.auth.signOut();
  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("error", "permissions");
  return NextResponse.redirect(loginUrl);
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const response = NextResponse.next({ request });

  const supabase = createServerClient(
    requiredEnv("NEXT_PUBLIC_SUPABASE_URL"),
    requiredEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    },
  );

  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();

  const userId =
    !claimsError && claimsData?.claims?.sub
      ? String(claimsData.claims.sub)
      : null;

  const { pathname, search } = request.nextUrl;
  const publicPath = isPublicPath(pathname);

  if (!userId && !publicPath) {
    const redirectTo = encodeURIComponent(`${pathname}${search}`);
    return NextResponse.redirect(
      new URL(`/login?redirectTo=${redirectTo}`, request.url),
    );
  }

  let role: string | null = null;
  if (userId) {
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", userId)
      .maybeSingle();

    if (profileError) {
      return failClosedProfileError(supabase, request);
    }

    role = profile?.role ?? null;

    if (role === "partner") {
      if (pathname.startsWith("/api/mcp")) {
        return NextResponse.json(
          { error: "Parceiros não têm acesso ao MCP." },
          { status: 403 },
        );
      }
      const partnerAllowed =
        pathname.startsWith("/parceiro") ||
        pathname.startsWith("/auth/callback") ||
        pathname === "/login";
      if (!partnerAllowed) {
        return NextResponse.redirect(new URL("/parceiro", request.url));
      }
    } else if (pathname.startsWith("/parceiro")) {
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  if (userId && pathname === "/login") {
    const dest = role === "partner" ? "/parceiro" : "/";
    return NextResponse.redirect(new URL(dest, request.url));
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};