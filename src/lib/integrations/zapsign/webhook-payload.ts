import type { Json } from "@/lib/db/types";
import type { ZapsignWebhookBody } from "@/lib/integrations/zapsign/types";

/** Campos que podem ir para o log — sem CPF, e-mail ou links de signatários. */
export type ZapsignWebhookLogPayload = {
  token?: string;
  event_type?: string;
  signer_token?: string | null;
  sandbox?: boolean;
  status?: string;
  external_id?: string;
};

export function readZapsignWebhookEventType(body: ZapsignWebhookBody): string | undefined {
  const raw = body.event_type ?? body.event;
  const t = raw?.trim();
  return t || undefined;
}

export function readZapsignSignerTokenFromWebhook(body: ZapsignWebhookBody): string | undefined {
  const nested = body.signer_who_signed?.token?.trim();
  if (nested) return nested;
  return body.signer_token?.trim() || undefined;
}

export function buildZapsignWebhookDedupeKey(body: ZapsignWebhookBody): string {
  const doc = body.token?.trim() ?? "unknown";
  const event = readZapsignWebhookEventType(body) ?? "unknown";
  const signer = readZapsignSignerTokenFromWebhook(body) ?? "";
  return `${doc}:${event}:${signer}`;
}

export function redactZapsignWebhookPayload(body: ZapsignWebhookBody): ZapsignWebhookLogPayload {
  const out: ZapsignWebhookLogPayload = {
    signer_token: readZapsignSignerTokenFromWebhook(body) ?? null,
  };
  if (body.token !== undefined) out.token = body.token;
  const eventType = readZapsignWebhookEventType(body);
  if (eventType !== undefined) out.event_type = eventType;
  if (body.sandbox !== undefined) out.sandbox = body.sandbox;
  if (body.status !== undefined) out.status = body.status;
  if (body.external_id !== undefined) out.external_id = body.external_id;
  return out;
}

export function redactZapsignWebhookPayloadJson(body: ZapsignWebhookBody): Json {
  return redactZapsignWebhookPayload(body) as Json;
}

/** Payloads espelhando a documentação ZapSign (sandbox). */
export const ZAPSIGN_WEBHOOK_FIXTURES = {
  docSignedPartial: {
    event_type: "doc_signed",
    sandbox: true,
    external_id: "00000000-0000-4000-8000-000000000001:00000000-0000-4000-8000-000000000002",
    token: "7b2ccf0d-7d0a-4f8e-9a1b-2c3d4e5f6a7b",
    status: "pending",
    signer_who_signed: {
      token: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      name: "Representante Demo",
      email: "rep.demo@example.test",
      status: "signed",
    },
  } satisfies ZapsignWebhookBody,

  docSignedFinal: {
    event_type: "doc_signed",
    sandbox: true,
    token: "7b2ccf0d-7d0a-4f8e-9a1b-2c3d4e5f6a7b",
    status: "signed",
    signer_who_signed: {
      token: "f9e8d7c6-b5a4-3210-fedc-ba9876543210",
      name: "Signatário Interno Demo",
      email: "interno.demo@example.test",
      status: "signed",
    },
  } satisfies ZapsignWebhookBody,

  docRefused: {
    event_type: "doc_refused",
    sandbox: true,
    token: "7b2ccf0d-7d0a-4f8e-9a1b-2c3d4e5f6a7b",
    status: "recusado",
    rejected_reason: "Não concordo com os termos.",
    signer_who_signed: {
      token: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    },
  } satisfies ZapsignWebhookBody,

  docDeleted: {
    event_type: "doc_deleted",
    sandbox: true,
    token: "7b2ccf0d-7d0a-4f8e-9a1b-2c3d4e5f6a7b",
    status: "deleted",
  } satisfies ZapsignWebhookBody,

  docExpired: {
    event_type: "doc_expired",
    sandbox: true,
    token: "7b2ccf0d-7d0a-4f8e-9a1b-2c3d4e5f6a7b",
    status: "pending",
  } satisfies ZapsignWebhookBody,
} as const;