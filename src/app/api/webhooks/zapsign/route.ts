import { NextResponse } from "next/server";
import { createAdmin } from "@/lib/db/client";
import { processZapsignWebhook } from "@/lib/integrations/zapsign/process-webhook";
import type { ZapsignWebhookBody } from "@/lib/integrations/zapsign/types";
import {
  readZapsignWebhookHeader,
  validateZapsignWebhookSecret,
} from "@/lib/integrations/zapsign/webhook-auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<NextResponse> {
  const secret = process.env.ZAPSIGN_WEBHOOK_SECRET;
  const header = readZapsignWebhookHeader(req);
  if (!validateZapsignWebhookSecret(header, secret)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: ZapsignWebhookBody;
  try {
    body = (await req.json()) as ZapsignWebhookBody;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const supabase = createAdmin();
  const result = await processZapsignWebhook(body, supabase);
  if (result.httpStatus === 401) {
    return NextResponse.json({ error: result.error }, { status: 401 });
  }
  return NextResponse.json({
    ok: true,
    duplicate: "duplicate" in result ? result.duplicate : false,
  });
}