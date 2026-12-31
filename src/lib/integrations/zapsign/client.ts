import {
  getZapsignApiBaseUrl,
  getZapsignApiToken,
  type ZapsignRuntimeEnv,
} from "@/lib/integrations/zapsign/config";
import type { ZapsignDocumentApi, ZapsignMetadataEntry } from "@/lib/integrations/zapsign/types";
import { isZapsignAutoSendSignerEmailsEnabled } from "@/lib/integrations/zapsign/config";

export class ZapsignApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function zapsignFetch(
  path: string,
  init?: RequestInit,
): Promise<Response> {
  const token = getZapsignApiToken();
  if (!token) {
    throw new ZapsignApiError(500, "ZapSign não configurado.");
  }
  const base = getZapsignApiBaseUrl();
  const url = path.startsWith("http") ? path : `${base}${path.startsWith("/") ? "" : "/"}${path}`;
  return fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
}

export async function zapsignGetDocument(docToken: string): Promise<ZapsignDocumentApi> {
  const res = await zapsignFetch(`/docs/${encodeURIComponent(docToken)}/`);
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new ZapsignApiError(res.status, text || `Falha ao detalhar documento (${res.status}).`);
  }
  return (await res.json()) as ZapsignDocumentApi;
}

export type ZapsignCreateDocumentInput = {
  externalId: string;
  base64Pdf: string;
  dateLimitToSign: string;
  metadata: ZapsignMetadataEntry[];
  clientSigner: { name: string; email: string; orderGroup: number };
  dryosSigner: { name: string; email: string; orderGroup: number };
  disableSignerEmails: boolean;
  allowRefuseSignature: boolean;
};

export async function zapsignCreateDocument(
  input: ZapsignCreateDocumentInput,
): Promise<ZapsignDocumentApi> {
  const autoEmail =
    isZapsignAutoSendSignerEmailsEnabled() && !input.disableSignerEmails;
  const body = {
    external_id: input.externalId,
    base64_pdf: input.base64Pdf,
    date_limit_to_sign: input.dateLimitToSign,
    metadata: input.metadata,
    signature_order_active: true,
    disable_signer_emails: input.disableSignerEmails,
    allow_refuse_signature: input.allowRefuseSignature,
    signers: [
      {
        name: input.clientSigner.name,
        email: input.clientSigner.email,
        send_automatic_email: autoEmail,
        order_group: input.clientSigner.orderGroup,
      },
      {
        name: input.dryosSigner.name,
        email: input.dryosSigner.email,
        send_automatic_email: autoEmail,
        order_group: input.dryosSigner.orderGroup,
      },
    ],
  };
  const res = await zapsignFetch("/docs/", { method: "POST", body: JSON.stringify(body) });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    if (res.status === 402) {
      throw new ZapsignApiError(402, "Plano ZapSign sem acesso à API.");
    }
    if (res.status === 401) {
      throw new ZapsignApiError(401, "Token ZapSign inválido.");
    }
    throw new ZapsignApiError(res.status, text || `Falha ao criar documento (${res.status}).`);
  }
  return (await res.json()) as ZapsignDocumentApi;
}

export async function zapsignRefuseDocument(docToken: string): Promise<void> {
  const res = await zapsignFetch("/refuse/", {
    method: "POST",
    body: JSON.stringify({ document_token: docToken }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new ZapsignApiError(res.status, text || `Falha ao cancelar documento (${res.status}).`);
  }
}

export function payloadSandboxMatchesEnv(
  payloadSandbox: boolean | undefined,
  env: ZapsignRuntimeEnv,
): boolean {
  if (payloadSandbox === undefined) return true;
  return payloadSandbox === (env === "sandbox");
}