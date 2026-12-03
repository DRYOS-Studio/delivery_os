import { describe, expect, it } from "vitest";
import { MAX_TASK_FILE_BYTES, MAX_TASK_FILES_PER_COMMENT, detectTaskFileMime, safeDownloadName, validateTaskUploadBatch } from "@/lib/tasks/task-files";
const bytes = (...v: number[]) => new Uint8Array([...v, ...new Array(16).fill(0)]);
describe("arquivos de tarefa — assinatura binária e limites", () => {
  it.each([
    [bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), "image/png"],
    [bytes(0xff, 0xd8, 0xff, 0xe0), "image/jpeg"],
    [new TextEncoder().encode("GIF89a........"), "image/gif"],
    [new TextEncoder().encode("RIFF....WEBPVP8 "), "image/webp"],
    [new TextEncoder().encode("%PDF-1.7\n"), "application/pdf"],
    [bytes(0x50, 0x4b, 0x03, 0x04), "application/zip"],
  ])("detecta pelo conteúdo %#", (b, mime) => expect(detectTaskFileMime(b)).toBe(mime));
  it("rejeita SVG e extensão falsa", () => {
    expect(detectTaskFileMime(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
    expect(detectTaskFileMime(new TextEncoder().encode("texto.png"))).toBeNull();
  });
  it("aceita exatamente 5 MiB e recusa acima/sem conteúdo/mais de 5", () => {
    expect(MAX_TASK_FILE_BYTES).toBe(5 * 1024 * 1024);
    expect(validateTaskUploadBatch([{ name: "a.png", size: MAX_TASK_FILE_BYTES }])).toBeNull();
    expect(validateTaskUploadBatch([{ name: "a.png", size: MAX_TASK_FILE_BYTES + 1 }])).toContain("5 MB");
    expect(validateTaskUploadBatch([{ name: "a.png", size: 0 }])).toContain("vazio");
    expect(validateTaskUploadBatch(Array.from({ length: MAX_TASK_FILES_PER_COMMENT + 1 }, (_, i) => ({ name: `${i}.png`, size: 1 })))).toContain("5 arquivos");
  });
  it("normaliza nome sem path/controle e escapa cabeçalho", () => {
    expect(safeDownloadName("../../a\u0000b\"c.pdf")).toBe("a_b_c.pdf");
  });
});
