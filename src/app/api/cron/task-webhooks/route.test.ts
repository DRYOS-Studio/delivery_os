import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const dispatch = vi.hoisted(() => ({
  batch: vi.fn(async () => ({ claimed: 0, delivered: 0, failed: 0 })),
}));

vi.mock("@/lib/db/client", () => ({
  createAdmin: () => ({}),
}));
vi.mock("@/lib/integrations/task-webhooks/dispatch", () => ({
  dispatchTaskWebhookBatch: dispatch.batch,
}));

import { GET } from "./route";

describe("GET /api/cron/task-webhooks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CRON_SECRET = "test-cron-secret";
    process.env.NEXT_PUBLIC_APP_URL = "https://app.example";
  });

  it("retorna 401 sem Authorization correto", async () => {
    const res = await GET(
      new NextRequest("http://localhost/api/cron/task-webhooks"),
    );
    expect(res.status).toBe(401);
    expect(dispatch.batch).not.toHaveBeenCalled();
  });

  it("despacha com Bearer CRON_SECRET", async () => {
    const res = await GET(
      new NextRequest("http://localhost/api/cron/task-webhooks", {
        headers: { authorization: "Bearer test-cron-secret" },
      }),
    );
    expect(res.status).toBe(200);
    expect(dispatch.batch).toHaveBeenCalledTimes(1);
    const body = await res.json();
    expect(body).toMatchObject({ ok: true, claimed: 0 });
  });
});