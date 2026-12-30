import { createHmac } from "node:crypto";

/** Header value: `sha256=<hex>` sobre o corpo bruto UTF-8. */
export function signTaskWebhookBody(
  body: string,
  signingSecret: string,
): string {
  const digest = createHmac("sha256", signingSecret).update(body, "utf8").digest("hex");
  return `sha256=${digest}`;
}

/** Headers do POST outbound; GitHub-compatible `X-Hub-Signature-256` usa o mesmo valor que DeliveryOS. */
export function buildTaskWebhookPostHeaders(input: {
  body: string;
  signingSecret: string;
  eventType: string;
  deliveryId: string;
}): Record<string, string> {
  const signature = signTaskWebhookBody(input.body, input.signingSecret);
  return {
    "Content-Type": "application/json",
    "X-DeliveryOS-Signature": signature,
    "X-Hub-Signature-256": signature,
    "X-DeliveryOS-Event": input.eventType,
    "X-DeliveryOS-Delivery-Id": input.deliveryId,
  };
}

export function verifyTaskWebhookSignature(
  body: string,
  signingSecret: string,
  headerValue: string | null | undefined,
): boolean {
  if (!headerValue) return false;
  const expected = signTaskWebhookBody(body, signingSecret);
  if (headerValue.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) {
    diff |= expected.charCodeAt(i) ^ headerValue.charCodeAt(i);
  }
  return diff === 0;
}