import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const START = new Date("2026-12-30T11:00:00Z").getTime();
const SEND_MS = 10_000;

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  batch: vi.fn(async () => ({ claimed: 0, delivered: 0, failed: 0 })),
}));

vi.mock("@/lib/db/client", () => ({ createAdmin: () => ({}) }));
vi.mock("@/lib/notifications/dispatcher", () => ({ dispatch: mocks.dispatch }));
vi.mock("@/lib/integrations/task-webhooks/dispatch", () => ({
  TASK_WEBHOOK_START_BUDGET_MS: 35_000,
  dispatchTaskWebhookBatch: mocks.batch,
}));
vi.mock("@/lib/notifications/webhook-resolve", () => ({
  resolveGlobalDigestWebhook: () => "https://hook.example",
}));
vi.mock("@/lib/notifications/detectors/daily-digest", () => ({
  collectDailyDigest: async () => ({}),
  dailyDigestAlreadySent: async () => false,
  getDigestSubjectId: () => "digest",
  hasDigestContent: () => true,
}));
vi.mock("@/lib/notifications/detectors/frente-stale", () => ({
  listStaleFrentesPendingNotification: async () =>
    Array.from({ length: 10 }, (_, i) => ({ frente_id: `f${i}` })),
}));
vi.mock("@/lib/notifications/detectors/sla-breach", () => ({
  listOpenSlaIncidentsPendingNotification: async () => [
    { incident_id: "i1", breach: {} },
  ],
}));

import { GET } from "./route";

const call = (headers: Record<string, string>) =>
  GET(new Request("http://localhost/api/cron/notifications", { headers }));

describe("GET /api/cron/notifications", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ now: START });
    vi.stubEnv("CRON_SECRET", "test-cron-secret");
    mocks.dispatch.mockImplementation(async () => {
      vi.setSystemTime(Date.now() + SEND_MS);
      return { ok: true, status: 200 };
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("recusa sem o segredo, com header da Vercel ou com CRON_SECRET vazio", async () => {
    expect((await call({})).status).toBe(401);
    expect((await call({ "x-vercel-cron": "1" })).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "");
    expect((await call({ authorization: "Bearer " })).status).toBe(401);
    expect(mocks.dispatch).not.toHaveBeenCalled();
  });

  it("com frentes lentas, o SLA sai primeiro, o resumo ainda sai e fica abaixo de 60 s", async () => {
    const res = await call({ authorization: "Bearer test-cron-secret" });
    const body = await res.json();
    expect(body.stale).toEqual({ detected: 10, success: 2, failed: 0 });
    expect(body.sla).toEqual({ detected: 1, success: 1, failed: 0 });
    expect(body.daily_digest.success).toBe(1);
    expect(Date.now() - START).toBeLessThan(60_000);
    expect(mocks.batch).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ deadlineMs: START + 35_000 }),
    );
  });
});
