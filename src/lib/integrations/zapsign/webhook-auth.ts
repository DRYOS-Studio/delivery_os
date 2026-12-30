import { timingSafeEqual } from "node:crypto";
import { ZAPSIGN_WEBHOOK_HEADER } from "@/lib/integrations/zapsign/config";

export function validateZapsignWebhookSecret(
  headerValue: string | null,
  expected: string | undefined,
): boolean {
  if (!expected || expected.length === 0) return false;
  if (!headerValue) return false;
  const a = Buffer.from(headerValue, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function readZapsignWebhookHeader(req: Request): string | null {
  return req.headers.get(ZAPSIGN_WEBHOOK_HEADER);
}