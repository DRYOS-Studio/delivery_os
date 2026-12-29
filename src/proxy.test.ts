import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { proxy } from "@/proxy";

const getClaims = vi.fn();
const getUser = vi.fn();
const signOut = vi.fn().mockResolvedValue({ error: null });
const from = vi.fn();

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: { getClaims, getUser, signOut },
    from,
  }),
}));

function makeRequest(path: string): NextRequest {
  return new NextRequest(new URL(path, "http://localhost:3000"));
}

function mockProfile(role: string | null, error: { message: string } | null) {
  from.mockReturnValue({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({ data: role ? { role } : null, error }),
      }),
    }),
  });
}

describe("proxy — personas e falhas", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "pk_test";
    getClaims.mockReset();
    getUser.mockReset();
    signOut.mockClear();
    from.mockReset();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("anônimo em rota protegida → login", async () => {
    getClaims.mockResolvedValue({ data: null, error: null });
    const res = await proxy(makeRequest("/tasks"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/login");
  });

  it("token inválido (claims erro) → login", async () => {
    getClaims.mockResolvedValue({
      data: null,
      error: { message: "Invalid JWT" },
    });
    const res = await proxy(makeRequest("/"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/login");
  });

  it("getClaims lança exceção → tratado como anônimo", async () => {
    getClaims.mockRejectedValue(new Error("crypto unavailable"));
    const res = await proxy(makeRequest("/operations"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/login");
  });

  it("membro/admin segue para a rota", async () => {
    getClaims.mockResolvedValue({
      data: { claims: { sub: "admin-1" } },
      error: null,
    });
    mockProfile("admin", null);
    const res = await proxy(makeRequest("/tasks"));
    expect(res.status).toBe(200);
    expect(signOut).not.toHaveBeenCalled();
  });

  it("partner fora do portal → /parceiro", async () => {
    getClaims.mockResolvedValue({
      data: { claims: { sub: "p-1" } },
      error: null,
    });
    mockProfile("partner", null);
    const res = await proxy(makeRequest("/clients"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/parceiro");
  });

  it("membro em /parceiro → /", async () => {
    getClaims.mockResolvedValue({
      data: { claims: { sub: "m-1" } },
      error: null,
    });
    mockProfile("member", null);
    const res = await proxy(makeRequest("/parceiro"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toMatch(/\/$/);
  });

  it("erro persistente em profiles → 503 sem signOut (API JSON)", async () => {
    getClaims.mockResolvedValue({
      data: { claims: { sub: "u-1" } },
      error: null,
    });
    from.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: null,
            error: { message: "timeout" },
          }),
        }),
      }),
    });

    const promise = proxy(makeRequest("/api/me/role"));
    await vi.advanceTimersByTimeAsync(100);
    const res = await promise;

    expect(signOut).not.toHaveBeenCalled();
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error).toContain("permissões");
  });

  it("login com claims mas sessão revogada (getUser falha) → signOut local, sem redirect", async () => {
    getClaims.mockResolvedValue({
      data: { claims: { sub: "u-1" } },
      error: null,
    });
    getUser.mockResolvedValue({
      data: { user: null },
      error: { message: "revoked" },
    });
    mockProfile("member", null);

    const res = await proxy(makeRequest("/login?redirectTo=%2F"));

    expect(getUser).toHaveBeenCalled();
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });

  it("login com sessão válida → redirect home (membro)", async () => {
    getClaims.mockResolvedValue({
      data: { claims: { sub: "u-1" } },
      error: null,
    });
    getUser.mockResolvedValue({
      data: { user: { id: "u-1" } },
      error: null,
    });
    mockProfile("member", null);

    const res = await proxy(makeRequest("/login"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toMatch(/\/$/);
    expect(signOut).not.toHaveBeenCalled();
  });

  it("login com sessão válida partner → /parceiro", async () => {
    getClaims.mockResolvedValue({
      data: { claims: { sub: "p-1" } },
      error: null,
    });
    getUser.mockResolvedValue({
      data: { user: { id: "p-1" } },
      error: null,
    });
    mockProfile("partner", null);

    const res = await proxy(makeRequest("/login"));
    expect(res.headers.get("location")).toContain("/parceiro");
  });
});