import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  rpc: vi.fn(), inserts: [] as unknown[], deletes: [] as string[][], removes: [] as string[][],
  download: vi.fn(), fileRow: null as null | Record<string, unknown>,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/server", () => ({
  requireUserAction: async () => ({ ok: true, data: { id: "u" } }),
  getProfile: async () => ({ user: { id: "u" }, role: "member", personId: null }),
}));
vi.mock("@/lib/db/client", () => ({
  createServer: async () => ({
    rpc: m.rpc,
    storage: { from: () => ({
      download: m.download,
      remove: async (paths: string[]) => { m.removes.push(paths); return { data: paths.map((name) => ({ name })), error: null }; },
    }) },
    from: () => ({
      insert: (rows: unknown[]) => { m.inserts.push(...rows); return { select: async () => ({ data: rows, error: null }) }; },
      delete: () => ({ in: (_c: string, ids: string[]) => ({ select: async () => { m.deletes.push(ids); return { data: ids.map((id) => ({ id })), error: null }; } }) }),
      select: () => ({ eq: () => ({ in: async () => ({ data: m.fileRow ? [m.fileRow] : [], error: null }) }) }),
    }),
  }),
}));
import {
  decideDesignReviewAction,
  finalizeTaskFilesAction,
  prepareTaskFileUploadsAction,
  registerDeliveryVersionByLinkAction,
  submitDesignReviewAction,
} from "./design-workbench";

const T = "dd000000-0000-4000-8000-000000000003";
const V = "fa000000-0000-4000-8000-000000000001";
describe("bancada de design — actions", () => {
  beforeEach(() => { vi.clearAllMocks(); m.inserts = []; m.deletes = []; m.removes = []; m.fileRow = null; });

  it("decisão sem motivo nem chega ao banco", async () => {
    expect(await decideDesignReviewAction(T, V, "approved", "  ")).toMatchObject({ ok: false, code: "validation_reason" });
    expect(m.rpc).not.toHaveBeenCalled();
  });
  it("conflito de versão vira state_conflict, não sucesso", async () => {
    m.rpc.mockResolvedValueOnce({ data: null, error: { code: "40001", message: "A versão mudou; revise a versão atual." } });
    expect(await decideDesignReviewAction(T, V, "changes_requested", "Ajustar")).toMatchObject({ ok: false, code: "state_conflict" });
  });
  it("link inválido não chama o banco", async () => {
    expect(await registerDeliveryVersionByLinkAction(T, "javascript:alert(1)", "", "")).toMatchObject({ ok: false, code: "validation_failed" });
    expect(m.rpc).not.toHaveBeenCalled();
  });
  it("entrega por link usa register_design_delivery_version", async () => {
    m.rpc.mockResolvedValueOnce({ data: V, error: null });
    expect(await registerDeliveryVersionByLinkAction(T, "https://drive.google.com/file/d/abc/view", "Pasta criativos", "v2")).toMatchObject({ ok: true, data: { id: V } });
    expect(m.rpc).toHaveBeenCalledWith("register_design_delivery_version", {
      p_task_id: T,
      p_delivery_url: "https://drive.google.com/file/d/abc/view",
      p_delivery_description: "Pasta criativos",
      p_note: "v2",
    });
  });
  it("RPC sem retorno não é sucesso", async () => {
    m.rpc.mockResolvedValueOnce({ data: null, error: null });
    expect(await submitDesignReviewAction(T)).toMatchObject({ ok: false });
  });
  it("prepara upload só com tipos/limites válidos e grava metadados pendentes", async () => {
    expect(await prepareTaskFileUploadsAction(T, "delivery", null, [{ name: "a.svg", size: 1, type: "image/svg+xml" }])).toMatchObject({ ok: false });
    expect(m.inserts).toHaveLength(0);
    const ok = await prepareTaskFileUploadsAction(T, "delivery", null, [{ name: "a.png", size: 10, type: "image/png" }]);
    expect(ok).toMatchObject({ ok: true });
    expect(m.inserts[0]).toMatchObject({ task_id: T, purpose: "delivery", mime_type: "image/png", size_bytes: 10 });
  });
  it("conteúdo falso após upload é removido (objeto e metadado) e recusado", async () => {
    m.fileRow = { id: V, task_id: T, storage_path: `${T}/${V}`, mime_type: "image/png", size_bytes: 6, verified_at: null, uploaded_by: "u" };
    m.download.mockResolvedValueOnce({ data: new Blob([new TextEncoder().encode("<svg/>")]), error: null });
    expect(await finalizeTaskFilesAction(T, [V])).toMatchObject({ ok: false });
    expect(m.removes[0]).toEqual([`${T}/${V}`]);
    expect(m.deletes[0]).toEqual([V]);
    expect(m.rpc).not.toHaveBeenCalled();
  });
});
