import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { e164ToZernioParticipantId } from "@/lib/utils/phone";
import { getZernioWhatsAppConfig } from "./zernio-config";

const TIMEOUT_MS = 15_000;
const TEMPLATE_LANGUAGE = "pt_BR";

export type ZernioTemplateName =
  | "deliveryos_tarefa_atribuida"
  | "deliveryos_cobranca_tarefa"
  | "deliveryos_resumo_tarefas_atrasadas";

export type WhatsAppNotificationEvent =
  | "whatsapp_task_assigned"
  | "whatsapp_task_charge"
  | "whatsapp_task_overdue_summary";

export type WhatsAppLogSubjectKind = "task" | "person";

export type SendZernioTemplateInput = {
  eventType: WhatsAppNotificationEvent;
  operationId: string;
  /** Usado no payload e como fallback de subject_id. */
  taskId: string;
  personId: string;
  phoneE164: string;
  templateName: ZernioTemplateName;
  templateParams: string[];
  supabaseAdmin: SupabaseClient<Database>;
  subjectKind?: WhatsAppLogSubjectKind;
  subjectId?: string;
};

export type SendZernioTemplateResult =
  | { ok: true; status: number; skipped?: false }
  | { ok: true; skipped: true; reason: string }
  | { ok: false; error: string; status: number };

function logDispatch(
  message: string,
  extra?: Record<string, unknown>,
): void {
  console.info("[zernio-whatsapp]", message, extra ?? "");
}

function logDispatchError(
  message: string,
  extra?: Record<string, unknown>,
): void {
  console.error("[zernio-whatsapp]", message, extra ?? "");
}

async function writeNotificationLog(
  input: SendZernioTemplateInput,
  status: number,
  payload: Record<string, unknown>,
  supabaseAdmin: SupabaseClient<Database>,
): Promise<void> {
  const subjectKind = input.subjectKind ?? "task";
  const subjectId = input.subjectId ?? input.taskId;
  const { error } = await supabaseAdmin.from("notifications_log").insert({
    operation_id: input.operationId,
    event_type: input.eventType,
    subject_kind: subjectKind,
    subject_id: subjectId,
    payload: payload as Database["public"]["Tables"]["notifications_log"]["Insert"]["payload"],
    response_status: status,
  });
  if (error) {
    logDispatchError("falha ao gravar notifications_log", {
      taskId: input.taskId,
      error: error.message,
    });
  }
}

/**
 * Envia template Utility via Zernio. Nunca lança — retorna resultado estruturado.
 */
export async function sendZernioWhatsAppTemplate(
  input: SendZernioTemplateInput,
): Promise<SendZernioTemplateResult> {
  const config = getZernioWhatsAppConfig();
  const basePayload = {
    v: 1 as const,
    channel: "whatsapp" as const,
    provider: "zernio" as const,
    template: input.templateName,
    template_language: TEMPLATE_LANGUAGE,
    template_params: input.templateParams,
    person_id: input.personId,
    task_id: input.taskId,
    phone_e164: input.phoneE164,
  };

  if (!config) {
    logDispatch("skip: Zernio não configurado", { taskId: input.taskId });
    return { ok: true, skipped: true, reason: "zernio_not_configured" };
  }

  const participantId = e164ToZernioParticipantId(input.phoneE164);
  if (!participantId) {
    logDispatchError("telefone inválido para Zernio", {
      personId: input.personId,
    });
    await writeNotificationLog(input, 0, { ...basePayload, error: "invalid_phone" }, input.supabaseAdmin);
    return { ok: false, error: "invalid_phone", status: 0 };
  }

  const url = `${config.apiBaseUrl}/v1/inbox/conversations`;
  const body = {
    accountId: config.accountId,
    participantId,
    templateName: input.templateName,
    templateLanguage: TEMPLATE_LANGUAGE,
    templateParams: input.templateParams,
  };

  let status = 0;
  let errMsg: string | null = null;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: "manual",
    });
    status = res.status;
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      errMsg = text ? `HTTP ${status}: ${text.slice(0, 200)}` : `HTTP ${status}`;
    }
  } catch (e) {
    errMsg = e instanceof Error ? e.message : "unknown error";
  }

  await writeNotificationLog(
    input,
    status,
    {
      ...basePayload,
      request: { participantId, templateParams: input.templateParams },
      ...(errMsg ? { error: errMsg } : {}),
    },
    input.supabaseAdmin,
  );

  if (errMsg) {
    logDispatchError("falha no envio", {
      taskId: input.taskId,
      template: input.templateName,
      status,
      errMsg,
    });
    return { ok: false, error: errMsg, status };
  }

  logDispatch("enviado", {
    taskId: input.taskId,
    template: input.templateName,
    status,
  });
  return { ok: true, status };
}