import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/types";
import {
  dispatchTaskWebhookBatch,
  TASK_WEBHOOK_START_BUDGET_MS,
} from "@/lib/integrations/task-webhooks/dispatch";

vi.mock("@/lib/notifications/webhook-url-dns", () => ({
  validateWebhookDestinationUrl: async () => null,
}));

const DELIVERY_MS = 15_000;

function fakeOutbox(pending: number) {
  const claimSizes: number[] = [];
  let left = pending;
  const rpc = vi.fn(async (name: string, args: { p_limit?: number }) => {
    if (name !== "claim_task_webhook_outbox_batch") return { data: null, error: null };
    const n = Math.min(left, args.p_limit ?? 0);
    left -= n;
    claimSizes.push(n);
    return {
      data: Array.from({ length: n }, (_, i) => ({
        outbox_id: `o-${left}-${i}`,
        target_url: "https://hook.example",
        signing_secret: "s",
        event_type: "task.webhook_test",
        task_id: null,
        occurred_at: "2026-12-30T00:00:00Z",
        actor_snapshot: {},
        payload: {},
      })),
      error: null,
    };
  });
  return {
    supabase: { rpc } as unknown as SupabaseClient<Database>,
    claimSizes,
    left: () => left,
  };
}

describe("dispatchTaskWebhookBatch — limite de 60 s do host", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        vi.setSystemTime(Date.now() + DELIVERY_MS);
        return new Response("ok");
      }),
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("para antes dos 60 s e não reivindica o que não vai entregar", async () => {
    const box = fakeOutbox(50);
    const start = Date.now();
    const result = await dispatchTaskWebhookBatch(box.supabase, {
      appBaseUrl: "https://app.example",
      limit: 50,
    });
    expect(Date.now() - start).toBeLessThan(60_000);
    expect(result).toEqual({ claimed: 3, delivered: 3, failed: 0 });
    expect(box.left()).toBe(47);
    expect(TASK_WEBHOOK_START_BUDGET_MS + DELIVERY_MS).toBeLessThan(60_000);
  });

  it("não reivindica nada com o prazo já vencido", async () => {
    const box = fakeOutbox(5);
    const result = await dispatchTaskWebhookBatch(box.supabase, {
      appBaseUrl: "https://app.example",
      deadlineMs: Date.now(),
    });
    expect(result.claimed).toBe(0);
    expect(box.claimSizes).toEqual([]);
  });

  it("respeita limit e termina com a fila vazia", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("ok")));
    const opts = { appBaseUrl: "https://app.example", limit: 2 };
    expect((await dispatchTaskWebhookBatch(fakeOutbox(5).supabase, opts)).claimed).toBe(2);
    expect((await dispatchTaskWebhookBatch(fakeOutbox(1).supabase, opts)).claimed).toBe(1);
  });
});
