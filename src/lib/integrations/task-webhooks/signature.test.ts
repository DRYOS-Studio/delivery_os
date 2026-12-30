import { describe, expect, it } from "vitest";
import {
  buildTaskWebhookPostHeaders,
  signTaskWebhookBody,
  verifyTaskWebhookSignature,
} from "@/lib/integrations/task-webhooks/signature";

describe("task webhook HMAC signature", () => {
  it("signs JSON body as sha256=<hex>", () => {
    const body = JSON.stringify({ event: "task.created", task: { id: "a" } });
    const sig = signTaskWebhookBody(body, "super-secret-key-12345");
    expect(sig).toMatch(/^sha256=[a-f0-9]{64}$/);
    expect(verifyTaskWebhookSignature(body, "super-secret-key-12345", sig)).toBe(
      true,
    );
  });

  it("buildTaskWebhookPostHeaders inclui X-Hub-Signature-256 idêntico ao DeliveryOS", () => {
    const body = '{"event":"task.completed"}';
    const secret = "secret-one--------------";
    const headers = buildTaskWebhookPostHeaders({
      body,
      signingSecret: secret,
      eventType: "task.completed",
      deliveryId: "11111111-1111-4111-8111-111111111111",
    });
    const expected = signTaskWebhookBody(body, secret);
    expect(headers["Content-Type"]).toBe("application/json");
    expect(headers["X-DeliveryOS-Signature"]).toBe(expected);
    expect(headers["X-Hub-Signature-256"]).toBe(expected);
    expect(
      verifyTaskWebhookSignature(body, secret, headers["X-Hub-Signature-256"]),
    ).toBe(true);
  });

  it("rejects tampered body or wrong secret", () => {
    const body = '{"event":"task.created"}';
    const sig = signTaskWebhookBody(body, "secret-one--------------");
    expect(verifyTaskWebhookSignature(body, "secret-two--------------", sig)).toBe(
      false,
    );
    expect(
      verifyTaskWebhookSignature(body + " ", "secret-one--------------", sig),
    ).toBe(false);
  });
});