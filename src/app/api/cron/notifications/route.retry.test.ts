import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/client", async () => {
  const { memoryClient } = await import("@/lib/notifications/test-support/memory-db");
  return { createAdmin: memoryClient };
});
vi.mock("@/lib/integrations/task-webhooks/dispatch", () => ({
  TASK_WEBHOOK_START_BUDGET_MS: 35_000,
  dispatchTaskWebhookBatch: async () => ({ claimed: 0, delivered: 0, failed: 0 }),
}));
vi.mock("@/lib/notifications/webhook-resolve", () => ({
  resolveGlobalDigestWebhook: () => "https://digest.example.com/hook",
  resolveOperationWebhookFromDb: async () => "https://alerts.example.com/hook",
}));
vi.mock("@/lib/notifications/detectors/daily-digest", async (original) => ({
  ...(await original<typeof import("@/lib/notifications/detectors/daily-digest")>()),
  collectDailyDigest: async () => ({}),
  hasDigestContent: () => true,
}));

import { db } from "@/lib/notifications/test-support/memory-db";
import { GET } from "./route";

const operation = {
  id: "op1",
  name: "Operação",
  response_hours: 1,
  resolution_hours: 2,
  archived_at: null,
  client: { id: "c1", name: "Cliente" },
};
const frente = (id: string) => ({
  id,
  name: id,
  actionable_status: "aguardando retorno do cliente",
  actionable_status_since: "2026-12-01T00:00:00Z",
  operation,
});

type Sent = { body: string; headers: Record<string, string> };

let sends: string[] = [];
let keys: string[] = [];
let respond: (subject: string) => { status: number; tookMs?: number };

async function runAt(iso: string): Promise<string[]> {
  vi.setSystemTime(new Date(iso));
  sends = [];
  keys = [];
  const res = await GET(
    new Request("http://localhost/api/cron/notifications", {
      headers: { authorization: "Bearer test-cron-secret" },
    }),
  );
  expect(res.status).toBe(200);
  return sends;
}

describe("cron de notificações: execuções seguidas", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.stubEnv("CRON_SECRET", "test-cron-secret");
    db.frentes = [frente("f1")];
    db.sla_incidents = [
      {
        id: "i1",
        title: "Incidente",
        severity: "high",
        status: "open",
        opened_at: "2026-12-29T00:00:00Z",
        responded_at: null,
        resolved_at: null,
        operation,
      },
    ];
    db.notifications_log = [];
    respond = () => ({ status: 200 });
    vi.stubGlobal("fetch", async (_url: string, init: Sent) => {
      keys.push(init.headers["Idempotency-Key"] ?? "");
      const body = JSON.parse(init.body);
      const subject = body.event === "daily_digest" ? body.event : body.subject.id;
      sends.push(subject);
      const { status, tookMs = 0 } = respond(subject);
      vi.setSystemTime(Date.now() + tookMs);
      return new Response(null, { status });
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("não repete o que foi entregue", async () => {
    expect(await runAt("2026-12-30T11:00:00Z")).toEqual(["i1", "f1", "daily_digest"]);
    expect(await runAt("2026-12-30T11:30:00Z")).toEqual([]);
    expect(await runAt("2026-12-30T22:30:00Z")).toEqual([]);
  });

  it("tenta de novo só o que falhou", async () => {
    respond = (s) => ({ status: s === "f1" ? 200 : 500 });
    expect(await runAt("2026-12-30T11:00:00Z")).toEqual(["i1", "f1", "daily_digest"]);
    respond = () => ({ status: 200 });
    expect(await runAt("2026-12-30T11:30:00Z")).toEqual(["i1", "daily_digest"]);
    expect(await runAt("2026-12-30T12:00:00Z")).toEqual([]);
  });

  it("resumo entregue no fim do dia não atrasa o da manhã seguinte", async () => {
    respond = (s) => ({ status: s === "daily_digest" ? 500 : 200 });
    await runAt("2026-12-30T11:00:00Z");
    respond = () => ({ status: 200 });
    expect(await runAt("2026-12-30T22:30:00Z")).toEqual(["daily_digest"]);
    expect(await runAt("2026-12-31T11:00:00Z")).toContain("daily_digest");
  });

  it("com frentes lentas o SLA sai, e quem falhou vai para o fim da fila", async () => {
    db.frentes = ["f1", "f2", "f3", "f4"].map(frente);
    respond = (s) =>
      s.startsWith("f") ? { status: 504, tookMs: 10_000 } : { status: 200 };
    expect(await runAt("2026-12-30T11:00:00Z")).toEqual(["i1", "f1", "f2", "f3", "daily_digest"]);
    expect(await runAt("2026-12-30T11:30:00Z")).toEqual(["f4", "f1", "f2"]);
  });

  it("por vários dias seguidos, cada alerta sai uma vez por dia, sempre às 08:00", async () => {
    respond = () => ({ status: 200, tookMs: 2_000 });
    for (const day of ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]) {
      for (let slot = 0; slot < 24; slot++) {
        const at = new Date(Date.parse(`${day}T11:00:00Z`) + slot * 30 * 60_000).toISOString();
        expect([at, await runAt(at)]).toEqual([
          at,
          slot === 0 ? ["i1", "f1", "daily_digest"] : [],
        ]);
      }
    }
  });

  it("a chave de idempotência se repete na nova tentativa e muda no dia seguinte", async () => {
    respond = () => ({ status: 500 });
    await runAt("2026-12-30T11:00:00Z");
    const first = keys;
    expect(first).toContain("sla_breach:i1:2026-12-30");
    await runAt("2026-12-30T11:30:00Z");
    expect(keys).toEqual(first);
    await runAt("2026-12-31T11:00:00Z");
    expect(keys).toContain("sla_breach:i1:2026-12-31");
  });
});
