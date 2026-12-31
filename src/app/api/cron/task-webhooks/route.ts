/** Despacho dedicado (GET + CRON_SECRET), chamado pelo pg_cron a cada 10 min. SQL em docs/migrations-pending/20261230160000_task_webhook_pg_cron_net.sql. */
import { NextResponse } from "next/server";
import { createAdmin } from "@/lib/db/client";
import { dispatchTaskWebhookBatch } from "@/lib/integrations/task-webhooks/dispatch";

export const dynamic = "force-dynamic";

function isAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const auth = req.headers.get("authorization");
  return auth === `Bearer ${secret}`;
}

export async function GET(req: Request) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const appBaseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
  const supabase = createAdmin();

  try {
    const result = await dispatchTaskWebhookBatch(supabase, { appBaseUrl });
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    return NextResponse.json(
      {
        error: "task_webhook_dispatch_failed",
        detail: e instanceof Error ? e.message : "unknown",
      },
      { status: 500 },
    );
  }
}