import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/client", async () => {
  const { memoryClient } = await import("./test-support/memory-db");
  return { createAdmin: memoryClient };
});
vi.mock("./webhook-resolve", () => ({
  resolveOperationWebhookFromDb: async () => "https://alerts.example.com/hook",
}));

import { db } from "./test-support/memory-db";
import { maybeNotifySlaBreach } from "./triggers";

describe("maybeNotifySlaBreach", () => {
  const fetchMock = vi.fn();
  const triggerAt = async (iso: string) => {
    vi.setSystemTime(new Date(iso));
    await maybeNotifySlaBreach("i1");
    return fetchMock.mock.calls.length;
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    db.notifications_log = [];
    db.sla_incidents = [
      {
        id: "i1",
        title: "Incidente",
        severity: "high",
        status: "open",
        opened_at: "2026-12-29T00:00:00Z",
        responded_at: null,
        resolved_at: null,
        operation: {
          id: "op1",
          name: "Operação",
          response_hours: 1,
          resolution_hours: 2,
          archived_at: null,
          client: { id: "c1", name: "Cliente" },
        },
      },
    ];
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("após falha, mensagens seguidas não tentam de novo por 30 min", async () => {
    fetchMock.mockImplementation(async () => new Response(null, { status: 500 }));
    expect(await triggerAt("2026-12-30T12:00:00Z")).toBe(1);
    expect(await triggerAt("2026-12-30T12:00:10Z")).toBe(1);
    expect(await triggerAt("2026-12-30T12:29:00Z")).toBe(1);
    expect(await triggerAt("2026-12-30T12:31:00Z")).toBe(2);
  });

  it("entregue, só volta a enviar no dia seguinte em São Paulo", async () => {
    fetchMock.mockImplementation(async () => new Response(null, { status: 200 }));
    expect(await triggerAt("2026-12-30T12:00:00Z")).toBe(1);
    expect(await triggerAt("2026-12-31T02:59:00Z")).toBe(1);
    expect(await triggerAt("2026-12-31T03:01:00Z")).toBe(2);
  });
});
