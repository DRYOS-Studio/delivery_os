import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;

/** Banco em memória: detectores, dedup e dispatcher são os reais. */
const db = vi.hoisted(() => ({
  frentes: [] as Row[],
  sla_incidents: [] as Row[],
  notifications_log: [] as Row[],
}));

vi.mock("@/lib/db/client", () => ({
  createAdmin: () => ({
    from(table: keyof typeof db) {
      let rows = [...db[table]];
      const isLog = table === "notifications_log";
      const keep = (fn: (r: Row) => boolean) => {
        if (isLog) rows = rows.filter(fn);
        return query;
      };
      const val = (v: unknown) =>
        typeof v === "string" ? new Date(v).getTime() : Number(v);
      const query = {
        select: () => query,
        is: () => query,
        eq: (c: string, v: unknown) => keep((r) => r[c] === v),
        in: (c: string, v: unknown[]) => keep((r) => v.includes(r[c])),
        gt: (c: string, v: unknown) => keep((r) => val(r[c]) > val(v)),
        gte: (c: string, v: unknown) => keep((r) => val(r[c]) >= val(v)),
        lt: (c: string, v: unknown) => keep((r) => val(r[c]) < val(v)),
        or: (expr: string) => {
          expect(expr).toBe("response_status.lt.200,response_status.gte.300");
          return keep((r) => val(r.response_status) < 200 || val(r.response_status) >= 300);
        },
        order: (c: string) => {
          rows.sort((a, b) => val(b[c]) - val(a[c]));
          return query;
        },
        limit: (n: number) => {
          rows = rows.slice(0, n);
          return query;
        },
        insert: async (row: Row) => {
          db[table].push({ id: "log", sent_at: new Date().toISOString(), ...row });
          return { error: null };
        },
        then: (resolve: (v: { data: Row[]; error: null }) => void) =>
          resolve({ data: rows, error: null }),
      };
      return query;
    },
  }),
}));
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

let sends: string[] = [];
let respond: (subject: string) => { status: number; tookMs?: number };

async function runAt(iso: string): Promise<string[]> {
  vi.setSystemTime(new Date(iso));
  sends = [];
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
    vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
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
});
