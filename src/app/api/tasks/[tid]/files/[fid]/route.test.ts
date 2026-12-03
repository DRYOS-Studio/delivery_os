import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  profile: null as null | { role: string },
  file: null as null | Record<string, unknown>,
  sign: vi.fn(),
}));
vi.mock("@/lib/auth/server", () => ({ getProfile: async () => m.profile }));
vi.mock("@/lib/db/client", () => ({
  createServer: async () => ({
    from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: m.file, error: null }) }) }) }) }),
    storage: { from: () => ({ createSignedUrl: m.sign }) },
  }),
}));
import { GET } from "./route";
import { safeDownloadName } from "@/lib/tasks/task-files";

const T = "dd000000-0000-4000-8000-000000000003";
const F = "fa000000-0000-4000-8000-000000000001";
const call = (tid = T, fid = F) => GET(new Request("http://x"), { params: Promise.resolve({ tid, fid }) });

describe("download autenticado de arquivo de tarefa", () => {
  beforeEach(() => {
    m.profile = { role: "member" };
    m.file = { id: F, task_id: T, storage_path: `${T}/${F}`, filename: "peça \"final\".pdf", mime_type: "application/pdf", size_bytes: 5242880, verified_at: "2026-12-03" };
    m.sign.mockReset();
    m.sign.mockResolvedValue({ data: { signedUrl: "https://storage.example/signed?token=t" }, error: null });
  });
  it("sem sessão: 401; parceiro: 404", async () => {
    m.profile = null; expect((await call()).status).toBe(401);
    m.profile = { role: "partner" }; expect((await call()).status).toBe(404);
    expect(m.sign).not.toHaveBeenCalled();
  });
  it("pendente/sem acesso/caminho divergente: 404 sem assinar", async () => {
    m.file = { ...m.file, verified_at: null }; expect((await call()).status).toBe(404);
    m.file = null; expect((await call()).status).toBe(404);
    expect((await call("bad", F)).status).toBe(400);
    expect(m.sign).not.toHaveBeenCalled();
  });
  it("arquivo de 5 MB não passa pelo corpo da função: redireciona para URL assinada curta, como anexo", async () => {
    const res = await call();
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://storage.example/signed?token=t");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const [path, ttl, opts] = m.sign.mock.calls[0] ?? [];
    expect(path).toBe(`${T}/${F}`);
    expect(ttl).toBeLessThanOrEqual(60);
    expect(opts).toEqual({ download: safeDownloadName("peça \"final\".pdf") });
  });
  it("falha ao assinar: 500 sem vazar detalhe", async () => {
    m.sign.mockResolvedValue({ data: null, error: { message: "boom" } });
    const res = await call();
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("boom");
  });
});
