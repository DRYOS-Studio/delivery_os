import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

function requiredEnv(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`Missing required env var: ${key}`);
  return value;
}

import { isPublicPath } from "@/lib/auth/public-paths";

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

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname, search } = request.nextUrl;
  const publicPath = isPublicPath(pathname);

  if (!user && !publicPath) {
    const redirectTo = encodeURIComponent(`${pathname}${search}`);
    return NextResponse.redirect(
      new URL(`/login?redirectTo=${redirectTo}`, request.url),
    );
  }

  let role: string | null = null;
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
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

  if (user && pathname === "/login") {
    const dest = role === "partner" ? "/parceiro" : "/";
    return NextResponse.redirect(new URL(dest, request.url));
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
