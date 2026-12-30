import type { SupabaseClient } from "@supabase/supabase-js";
import { zapsignGetDocument } from "@/lib/integrations/zapsign/client";
import { getZapsignRuntimeEnv } from "@/lib/integrations/zapsign/config";
import { payloadSandboxMatchesEnv } from "@/lib/integrations/zapsign/client";
import { applyZapsignDocumentToContract } from "@/lib/integrations/zapsign/apply-document-state";
import type { ZapsignWebhookBody } from "@/lib/integrations/zapsign/types";
import type { Database } from "@/lib/db/types";
import type { Json } from "@/lib/db/types";

type Db = SupabaseClient<Database>;

const HANDLED_EVENTS = new Set([
  "doc_signed",
  "doc_refused",
  "doc_deleted",
  "doc_expired",
]);

function buildDedupeKey(body: ZapsignWebhookBody): string {
  const doc = body.token ?? "unknown";
  const event = body.event ?? "unknown";
  const signer = body.signer_token ?? "";
  return `${doc}:${event}:${signer}`;
}

export type ProcessZapsignWebhookResult =
  | { httpStatus: 200; duplicate: boolean }
  | { httpStatus: 401; error: string };

export async function processZapsignWebhook(
  body: ZapsignWebhookBody,
  supabase: Db,
): Promise<ProcessZapsignWebhookResult> {
  const docToken = body.token?.trim();
  const eventType = body.event?.trim();
  if (!docToken || !eventType) {
    await logEvent(supabase, {
      docToken: docToken ?? "missing",
      eventType: eventType ?? "missing",
      dedupeKey: buildDedupeKey(body),
      body,
      status: "ignored",
    });
    return { httpStatus: 200, duplicate: false };
  }

  if (!payloadSandboxMatchesEnv(body.sandbox, getZapsignRuntimeEnv())) {
    await logEvent(supabase, {
      docToken,
      eventType,
      dedupeKey: buildDedupeKey(body),
      body,
      status: "ignored",
      error: "Ambiente sandbox não confere com ZAPSIGN_ENV.",
    });
    return { httpStatus: 200, duplicate: false };
  }

  const dedupeKey = buildDedupeKey(body);
  const { data: existing } = await supabase
    .from("zapsign_webhook_events")
    .select("id")
    .eq("dedupe_key", dedupeKey)
    .maybeSingle();
  if (existing) {
    return { httpStatus: 200, duplicate: true };
  }

  if (!HANDLED_EVENTS.has(eventType)) {
    await logEvent(supabase, {
      docToken,
      eventType,
      dedupeKey,
      body,
      status: "ignored",
    });
    return { httpStatus: 200, duplicate: false };
  }

  const { data: contract } = await supabase
    .from("client_contracts")
    .select(
      "id, client_id, status, storage_path, filename, signature_status, zapsign_doc_token",
    )
    .eq("zapsign_doc_token", docToken)
    .maybeSingle();

  if (!contract) {
    await logEvent(supabase, {
      docToken,
      eventType,
      dedupeKey,
      body,
      status: "ignored",
    });
    return { httpStatus: 200, duplicate: false };
  }

  try {
    const doc = await zapsignGetDocument(docToken);
    await applyZapsignDocumentToContract(supabase, contract, doc, eventType);
    await logEvent(supabase, {
      docToken,
      eventType,
      dedupeKey,
      body,
      status: "processed",
      ...(body.signer_token ? { signerToken: body.signer_token } : {}),
    });
    return { httpStatus: 200, duplicate: false };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Erro ao processar webhook.";
    await logEvent(supabase, {
      docToken,
      eventType,
      dedupeKey,
      body,
      status: "error",
      error: message,
      ...(body.signer_token ? { signerToken: body.signer_token } : {}),
    });
    return { httpStatus: 200, duplicate: false };
  }
}

async function logEvent(
  supabase: Db,
  input: {
    docToken: string;
    eventType: string;
    dedupeKey: string;
    body: ZapsignWebhookBody;
    status: "processed" | "ignored" | "error";
    error?: string;
    signerToken?: string;
  },
): Promise<void> {
  await supabase.from("zapsign_webhook_events").insert({
    doc_token: input.docToken,
    event_type: input.eventType,
    signer_token: input.signerToken ?? null,
    dedupe_key: input.dedupeKey,
    payload: input.body as Json,
    status: input.status,
    error_message: input.error ?? null,
    processed_at: new Date().toISOString(),
  });
}