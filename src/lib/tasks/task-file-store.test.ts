import { describe, expect, it } from "vitest";
import { planTaskFileUploads, removeStoredTaskFiles, verifyTaskFileBytes, type TaskFileStoreClient } from "@/lib/tasks/task-file-store";

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
function client(opts: { failRemove?: boolean; deleteReturns?: number } = {}) {
  const log: string[] = [];
  const c: TaskFileStoreClient = {
    deleteFiles: async (ids: string[]) => { log.push(`delete:${ids.length}`); return { error: null, count: opts.deleteReturns ?? ids.length }; },
    remove: async (paths: string[]) => { log.push(`remove:${paths.length}`); return opts.failRemove ? { error: { message: "x" }, count: 0 } : { error: null, count: paths.length }; },
  };
  return { c, log };
}

describe("arquivos de tarefa — preparo, verificação e limpeza", () => {
  it("planeja tipos permitidos pela declaração e recusa SVG/desconhecido antes do banco", () => {
    expect(planTaskFileUploads([{ name: "a.PNG", size: 10, type: "image/png" }])).toEqual({ ok: true, files: [{ name: "a.PNG", size: 10, mime: "image/png" }] });
    expect(planTaskFileUploads([{ name: "a.svg", size: 10, type: "image/svg+xml" }])).toMatchObject({ ok: false });
    expect(planTaskFileUploads([{ name: "a.png", size: 10, type: "image/jpeg" }])).toMatchObject({ ok: false });
    expect(planTaskFileUploads([{ name: "a.png", size: 6 * 1024 * 1024, type: "image/png" }])).toMatchObject({ ok: false });
  });
  it("verifica bytes reais: tamanho e assinatura devem bater com os metadados", () => {
    expect(verifyTaskFileBytes(png, { size: png.length, mime: "image/png" })).toBeNull();
    expect(verifyTaskFileBytes(png, { size: png.length + 1, mime: "image/png" })).toContain("tamanho");
    expect(verifyTaskFileBytes(png, { size: png.length, mime: "application/pdf" })).toContain("conteúdo");
    expect(verifyTaskFileBytes(new TextEncoder().encode("<svg/>"), { size: 6, mime: "image/png" })).toContain("conteúdo");
  });
  it("remoção só confirma quando objetos e linhas foram removidos", async () => {
    const ok = client();
    expect(await removeStoredTaskFiles(ok.c, [{ id: "1", storagePath: "t/1" }])).toEqual({ ok: true });
    expect(ok.log).toEqual(["remove:1", "delete:1"]);
    expect(await removeStoredTaskFiles(client({ deleteReturns: 0 }).c, [{ id: "1", storagePath: "t/1" }])).toMatchObject({ ok: false });
    const failed = client({ failRemove: true });
    expect(await removeStoredTaskFiles(failed.c, [{ id: "1", storagePath: "t/1" }])).toMatchObject({ ok: false });
    expect(failed.log).toEqual(["remove:1"]);
  });
  it("objeto pendente ausente não impede limpar metadado quando permitido", async () => {
    const c = client();
    expect(await removeStoredTaskFiles(c.c, [{ id: "1", storagePath: "t/1" }], { allowMissingObjects: true })).toEqual({ ok: true });
  });
});
