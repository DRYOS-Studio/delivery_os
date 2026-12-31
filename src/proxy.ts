import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { isPublicPath } from "@/lib/auth/public-paths";
import {
  clearLocalSessionIfAuthRejected,
  fetchProfileRole,
  profileUnavailableResponse,
  resolveProxyIdentity,
} from "@/lib/auth/proxy-helpers";

function requiredEnv(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`Missing required env var: ${key}`);
  return value;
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

  const { userId } = await resolveProxyIdentity(supabase);

  const { pathname, search } = request.nextUrl;
  const publicPath = isPublicPath(pathname);

  if (!userId && !publicPath) {
    const redirectTo = encodeURIComponent(`${pathname}${search}`);
    return NextResponse.redirect(
      new URL(`/login?redirectTo=${redirectTo}`, request.url),
    );
  }

  if (userId && pathname === "/login") {
    const sessionValid = await clearLocalSessionIfAuthRejected(supabase);
    if (!sessionValid) {
      return response;
    }
  }

  let role: string | null = null;
  if (userId) {
    const profileResult = await fetchProfileRole(supabase, userId);
    if (!profileResult.ok) {
      return profileUnavailableResponse(request, response);
    }
    role = profileResult.role;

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

/**
 * Fora do proxy: rotas que autenticam por token próprio no handler (cada passagem
 * aqui é uma execução cobrada a mais). Rota nova nesses prefixos TEM de validar
 * token; src/proxy-matcher.test.ts cobra 401. `/api/integrations/google-calendar/*` fica
 * dentro: usa sessão, e é este proxy que barra o papel partner nela.
 */
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api/mcp(?:/|$)|api/cron/|api/webhooks/|api/integrations/ntfy(?:/|$)|.*\\..*).*)",
  ],
};