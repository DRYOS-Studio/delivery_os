import { NextResponse } from "next/server";
import { createAdmin } from "@/lib/db/client";
import {
  processAsaasWebhook,
  validateAsaasAccessToken,
  type AsaasWebhookBody,
} from "@/lib/integrations/asaas-webhook";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<NextResponse> {
  const token = req.headers.get("asaas-access-token");
  const secret = process.env.ASAAS_WEBHOOK_TOKEN;
  if (!validateAsaasAccessToken(token, secret)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: AsaasWebhookBody;
  try {
    body = (await req.json()) as AsaasWebhookBody;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const supabase = createAdmin();
  const result = await processAsaasWebhook(body, supabase);
  if (result.httpStatus !== 200) {
    return NextResponse.json(
      { error: "error" in result ? result.error : "error" },
      { status: result.httpStatus },
    );
  }
  return NextResponse.json({ ok: true, duplicate: result.duplicate });
}