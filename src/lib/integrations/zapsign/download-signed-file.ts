import { createHash } from "node:crypto";
import { zapsignGetDocument } from "@/lib/integrations/zapsign/client";

const BUCKET = "contracts";

export type SignedDownloadResult =
  | { ok: true; storagePath: string; sha256: string; sizeBytes: number }
  | { ok: false; error: string };

async function fetchPdfBytes(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Download do PDF assinado falhou (${res.status}).`);
  }
  const buf = new Uint8Array(await res.arrayBuffer());
  return buf;
}

export async function downloadSignedContractPdf(
  docToken: string,
  clientId: string,
  contractId: string,
  signedFileUrl: string | null | undefined,
  upload: (path: string, bytes: Uint8Array) => Promise<{ error: { message: string } | null }>,
): Promise<SignedDownloadResult> {
  let url = signedFileUrl?.trim() || null;
  if (!url) {
    const doc = await zapsignGetDocument(docToken);
    url = doc.signed_file?.trim() || null;
  }
  if (!url) {
    return { ok: false, error: "ZapSign não retornou link do arquivo assinado." };
  }

  let bytes: Uint8Array;
  try {
    bytes = await fetchPdfBytes(url);
  } catch {
    try {
      const doc = await zapsignGetDocument(docToken);
      const fresh = doc.signed_file?.trim();
      if (!fresh) return { ok: false, error: "Link do arquivo assinado expirado." };
      bytes = await fetchPdfBytes(fresh);
    } catch (e) {
      return {
        ok: false,
        error: e instanceof Error ? e.message : "Falha ao baixar PDF assinado.",
      };
    }
  }

  if (bytes.byteLength > 10 * 1024 * 1024) {
    return { ok: false, error: "PDF assinado maior que 10 MB." };
  }

  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const storagePath = `${clientId}/${contractId}-assinado.pdf`;
  const { error } = await upload(storagePath, bytes);
  if (error) return { ok: false, error: error.message };

  return { ok: true, storagePath, sha256, sizeBytes: bytes.byteLength };
}

export const ZAPSIGN_CONTRACTS_BUCKET = BUCKET;