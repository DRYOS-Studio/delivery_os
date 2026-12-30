import type { SupabaseClient } from "@supabase/supabase-js";
import { zapsignGetDocument } from "@/lib/integrations/zapsign/client";
import { getZapsignRuntimeEnv } from "@/lib/integrations/zapsign/config";
import { payloadSandboxMatchesEnv } from "@/lib/integrations/zapsign/client";
import { applyZapsignDocumentToContract } from "@/lib/integrations/zapsign/apply-document-state";
import type { ZapsignWebhookBody } from "@/lib/integrations/zapsign/types";
import type { Database } from "@/lib/db/types";
import {
  buildZapsignWebhookDedupeKey,
  readZapsignSignerTokenFromWebhook,
  readZapsignWebhookEventType,
  redactZapsignWebhookPayloadJson,
} from "@/lib/integrations/zapsign/webhook-payload";

type Db = SupabaseClient<Database>;

const HANDLED_EVENTS = new Set([
  "doc_signed",
  "doc_refused",
  "doc_deleted",
  "doc_expired",
]);

export type ProcessZapsignWebhookResult =
  | { httpStatus: 200; duplicate: boolean }
  | { httpStatus: 401; error: string };

async function findDedupeRow(
  supabase: Db,
  dedupeKey: string,
): Promise<{ id: string; status: string } | null> {
  const { data } = await supabase
    .from("zapsign_webhook_events")
    .select("id, status")
    .eq("dedupe_key", dedupeKey)
    .maybeSingle();
  return data;
}

export async function processZapsignWebhook(
  body: ZapsignWebhookBody,
  supabase: Db,
): Promise<ProcessZapsignWebhookResult> {
  const docToken = body.token?.trim();
  const eventType = readZapsignWebhookEventType(body);
  const dedupeKey = buildZapsignWebhookDedupeKey(body);

  if (!docToken || !eventType) {
    await logEvent(supabase, {
      docToken: docToken ?? "missing",
      eventType: eventType ?? "missing",
      dedupeKey,
      body,
      status: "ignored",
    });
    return { httpStatus: 200, duplicate: false };
  }

  if (!payloadSandboxMatchesEnv(body.sandbox, getZapsignRuntimeEnv())) {
    await logEvent(supabase, {
      docToken,
      eventType,
      dedupeKey,
      body,
      status: "ignored",
      error: "Ambiente sandbox não confere com ZAPSIGN_ENV.",
    });
    return { httpStatus: 200, duplicate: false };
  }

  const existing = await findDedupeRow(supabase, dedupeKey);
  if (existing && (existing.status === "processed" || existing.status === "ignored")) {
    return { httpStatus: 200, duplicate: true };
  }

  if (!HANDLED_EVENTS.has(eventType)) {
    await logEvent(supabase, {
      docToken,
      eventType,
      dedupeKey,
      body,
      status: "ignored",
      ...(existing?.status === "error" ? { existingId: existing.id } : {}),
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
      ...(existing?.status === "error" ? { existingId: existing.id } : {}),
    });
    return { httpStatus: 200, duplicate: false };
  }

  try {
    const doc = await zapsignGetDocument(docToken);
    await applyZapsignDocumentToContract(supabase, contract, doc, eventType);
    const signerToken = readZapsignSignerTokenFromWebhook(body);
    await logEvent(supabase, {
      docToken,
      eventType,
      dedupeKey,
      body,
      status: "processed",
      ...(signerToken ? { signerToken } : {}),
      ...(existing?.status === "error" ? { existingId: existing.id } : {}),
    });
    return { httpStatus: 200, duplicate: false };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Erro ao processar webhook.";
    const signerToken = readZapsignSignerTokenFromWebhook(body);
    await logEvent(supabase, {
      docToken,
      eventType,
      dedupeKey,
      body,
      status: "error",
      error: message,
      ...(signerToken ? { signerToken } : {}),
      ...(existing ? { existingId: existing.id } : {}),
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
    existingId?: string;
  },
): Promise<void> {
  const row = {
    doc_token: input.docToken,
    event_type: input.eventType,
    signer_token: input.signerToken ?? null,
    dedupe_key: input.dedupeKey,
    payload: redactZapsignWebhookPayloadJson(input.body),
    status: input.status,
    error_message: input.error ?? null,
    processed_at: new Date().toISOString(),
  };

  if (input.existingId) {
    await supabase.from("zapsign_webhook_events").update(row).eq("id", input.existingId);
    return;
  }

  const { error } = await supabase.from("zapsign_webhook_events").insert(row);
  if (error && input.status === "error") {
    const prior = await findDedupeRow(supabase, input.dedupeKey);
    if (prior) {
      await supabase.from("zapsign_webhook_events").update(row).eq("id", prior.id);
    }
  }
}