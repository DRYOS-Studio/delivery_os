import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PROXY_NETWORK_AUTH_CALLS_AFTER_GETCLAIMS_ES256,
  PROXY_NETWORK_AUTH_CALLS_BEFORE_GETCLAIMS,
  proxy,
} from "@/proxy";

const getClaims = vi.fn();
const signOut = vi.fn().mockResolvedValue({ error: null });
const from = vi.fn();

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: { getClaims, signOut },
    from,
  }),
}));

function makeRequest(path: string): NextRequest {
  return new NextRequest(new URL(path, "http://localhost:3000"));
}

describe("proxy auth network budget (3a)", () => {
  it("documenta idas à rede antes e depois (sem tempos)", () => {
    expect(PROXY_NETWORK_AUTH_CALLS_BEFORE_GETCLAIMS.getUser).toBe(1);
    expect(PROXY_NETWORK_AUTH_CALLS_BEFORE_GETCLAIMS.profiles).toBe(1);
    expect(
      PROXY_NETWORK_AUTH_CALLS_AFTER_GETCLAIMS_ES256.authUserEndpoint,
    ).toBe(0);
    expect(PROXY_NETWORK_AUTH_CALLS_AFTER_GETCLAIMS_ES256.profiles).toBe(1);
  });
});

describe("proxy partner routing", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "pk_test";
    getClaims.mockReset();
    signOut.mockClear();
    from.mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("redireciona anônimo para login em rota protegida", async () => {
    getClaims.mockResolvedValue({ data: null, error: null });
    const res = await proxy(makeRequest("/tasks"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/login");
  });

  it("falha fechado quando profiles retorna erro (signOut + login, sem loop)", async () => {
    getClaims.mockResolvedValue({
      data: { claims: { sub: "user-1" } },
      error: null,
    });
    from.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: null,
            error: { message: "db down" },
          }),
        }),
      }),
    });

    const res = await proxy(makeRequest("/"));
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(res.status).toBe(307);
    const location = res.headers.get("location") ?? "";
    expect(location).toContain("/login");
    expect(location).toContain("error=permissions");
  });

  it("bloqueia partner fora de /parceiro", async () => {
    getClaims.mockResolvedValue({
      data: { claims: { sub: "partner-1" } },
      error: null,
    });
    from.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { role: "partner" },
            error: null,
          }),
        }),
      }),
    });

    const res = await proxy(makeRequest("/tasks"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/parceiro");
  });
});