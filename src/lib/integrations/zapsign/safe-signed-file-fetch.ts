import { ZAPSIGN_MAX_PDF_BYTES } from "@/lib/integrations/zapsign/config";

const DEFAULT_ALLOWED_HOSTS = ["zapsign.s3.amazonaws.com"];

export function getZapsignSignedFileAllowedHosts(): string[] {
  const raw = process.env.ZAPSIGN_SIGNED_FILE_HOST_ALLOWLIST?.trim();
  if (!raw) return DEFAULT_ALLOWED_HOSTS;
  return raw
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
}

function assertAllowedHost(hostname: string): void {
  const host = hostname.toLowerCase();
  const allowed = getZapsignSignedFileAllowedHosts();
  if (!allowed.includes(host)) {
    throw new Error(`Host de download não permitido: ${host}`);
  }
}

function resolveRedirectUrl(current: string, location: string): string {
  return new URL(location, current).href;
}

export async function fetchSignedPdfWithSizeLimit(url: string): Promise<Uint8Array> {
  let current = url.trim();
  const maxHops = 5;

  for (let hop = 0; hop < maxHops; hop += 1) {
    const parsed = new URL(current);
    if (parsed.protocol !== "https:") {
      throw new Error("Download do PDF assinado exige HTTPS.");
    }
    assertAllowedHost(parsed.hostname);

    const res = await fetch(current, { redirect: "manual" });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) {
        throw new Error("Redirect sem Location ao baixar PDF assinado.");
      }
      current = resolveRedirectUrl(current, location);
      continue;
    }

    if (!res.ok) {
      throw new Error(`Download do PDF assinado falhou (${res.status}).`);
    }

    const reader = res.body?.getReader();
    if (!reader) {
      throw new Error("Resposta sem corpo ao baixar PDF assinado.");
    }

    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > ZAPSIGN_MAX_PDF_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new Error("PDF assinado maior que 10 MB.");
      }
      chunks.push(value);
    }

    const out = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return out;
  }

  throw new Error("Muitos redirects ao baixar PDF assinado.");
}