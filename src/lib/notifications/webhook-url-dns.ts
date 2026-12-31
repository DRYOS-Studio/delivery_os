import { lookup } from "node:dns/promises";
import {
  checkWebhookUrl,
  type WebhookUrlProblem,
  WEBHOOK_URL_PROBLEM_MESSAGE,
} from "@/lib/notifications/webhook-url";

/** dns.lookup não aceita AbortSignal nem tem limite próprio. */
export const DNS_LOOKUP_TIMEOUT_MS = 5_000;

export type WebhookUrlValidationProblem = WebhookUrlProblem | "dns_private" | "dns_failed";

export const WEBHOOK_DNS_PROBLEM_MESSAGE: Record<WebhookUrlValidationProblem, string> = {
  ...WEBHOOK_URL_PROBLEM_MESSAGE,
  dns_private: "O domínio resolve para endereço interno ou reservado.",
  dns_failed: "Não foi possível resolver o DNS do domínio.",
};

function isPrivateResolvedIp(address: string): boolean {
  const host = address.toLowerCase();
  if (host === "::1" || host === "0.0.0.0") return true;
  if (host.startsWith("127.")) return true;
  if (host.startsWith("10.")) return true;
  if (host.startsWith("192.168.")) return true;
  if (host.startsWith("169.254.")) return true;
  if (host.startsWith("100.")) {
    const parts = host.split(".");
    const b = Number(parts[1]);
    if (b >= 64 && b <= 127) return true;
  }
  const m = /^172\.(\d+)\./.exec(host);
  if (m) {
    const b = Number(m[1]);
    if (b >= 16 && b <= 31) return true;
  }
  if (host.startsWith("fc") || host.startsWith("fd")) return true;
  if (host.startsWith("fe80:")) return true;
  return false;
}

export function validateWebhookUrlSync(raw: string): WebhookUrlProblem | null {
  return checkWebhookUrl(raw);
}

/** HTTPS, host textual, porta 443 e DNS sem IP privado/metadata. */
export async function validateWebhookDestinationUrl(
  raw: string,
): Promise<WebhookUrlValidationProblem | null> {
  const sync = checkWebhookUrl(raw);
  if (sync) return sync;

  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return "invalid_url";
  }

  const hostname = url.hostname;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const records = await Promise.race([
      lookup(hostname, { all: true, verbatim: true }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("dns_timeout")),
          DNS_LOOKUP_TIMEOUT_MS,
        );
      }),
    ]);
    if (!records.length) return "dns_failed";
    for (const r of records) {
      if (isPrivateResolvedIp(r.address)) return "dns_private";
    }
  } catch {
    return "dns_failed";
  } finally {
    clearTimeout(timer);
  }

  return null;
}

export function webhookValidationMessage(
  problem: WebhookUrlValidationProblem,
): string {
  return WEBHOOK_DNS_PROBLEM_MESSAGE[problem];
}