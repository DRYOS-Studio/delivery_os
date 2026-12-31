export type ZapsignWebhookSignerRef = {
  token?: string;
  name?: string;
  email?: string;
  status?: string;
};

export type ZapsignWebhookBody = {
  /** Legado / exemplos antigos */
  event?: string;
  /** Campo enviado pela ZapSign */
  event_type?: string;
  token?: string;
  signer_token?: string;
  signer_who_signed?: ZapsignWebhookSignerRef;
  sandbox?: boolean;
  external_id?: string;
  rejected_reason?: string;
  status?: string;
};

export type ZapsignMetadataEntry = {
  key: string;
  value: string;
};

export type ZapsignSignerApi = {
  token: string;
  sign_url: string;
  status: string;
  name?: string;
  email?: string;
  order_group?: number;
  signed_at?: string | null;
};

export type ZapsignDocumentApi = {
  token: string;
  status: string;
  deleted?: boolean;
  deleted_at?: string | null;
  signed_file?: string | null;
  original_file?: string | null;
  signers: ZapsignSignerApi[];
  rejected_reason?: string | null;
};

export type ContractSignatureStatus =
  | "not_sent"
  | "sending"
  | "pending"
  | "partially_signed"
  | "signed_pending_file"
  | "signed"
  | "refused"
  | "cancelled"
  | "deleted"
  | "expired"
  | "error";