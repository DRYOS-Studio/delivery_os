import { createServer } from "@/lib/db/client";
import type { Database } from "@/lib/db/types";

export type ClientContractStatus =
  Database["public"]["Enums"]["client_contract_status"];

export type ClientContractRow = {
  id: string;
  clientId: string;
  operationId: string | null;
  label: string;
  monthlyValue: number | null;
  implementationFee: number | null;
  implementationFeeDate: string | null;
  implementationFeePaid: boolean;
  firstBillingDate: string | null;
  currency: string;
  reajusteNotes: string | null;
  startDate: string | null;
  endDate: string | null;
  paymentDayOfMonth: number | null;
  status: ClientContractStatus;
  notes: string | null;
  filename: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  storagePath: string | null;
  createdAt: string;
  updatedAt: string;
  statusChangedAt: string | null;
  zapsignDocToken: string | null;
  zapsignEnv: string | null;
  signatureStatus: string | null;
  signatureSentAt: string | null;
  signatureCompletedAt: string | null;
  signatureError: string | null;
};

export type ClientContractDetail = ClientContractRow;

const CONTRACT_SELECT =
  "id, client_id, operation_id, label, monthly_value, implementation_fee, implementation_fee_date, implementation_fee_paid, first_billing_date, currency, reajuste_notes, start_date, end_date, payment_day_of_month, status, status_changed_at, notes, filename, mime_type, size_bytes, storage_path, created_at, updated_at, zapsign_doc_token, zapsign_env, signature_status, signature_sent_at, signature_completed_at, signature_error";

type Raw = {
  id: string;
  client_id: string;
  operation_id: string | null;
  label: string;
  monthly_value: number | null;
  implementation_fee: number | null;
  implementation_fee_date: string | null;
  implementation_fee_paid: boolean;
  first_billing_date: string | null;
  currency: string;
  reajuste_notes: string | null;
  start_date: string | null;
  end_date: string | null;
  payment_day_of_month: number | null;
  status: ClientContractStatus;
  notes: string | null;
  filename: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  storage_path: string | null;
  created_at: string;
  updated_at: string;
  status_changed_at: string | null;
  zapsign_doc_token: string | null;
  zapsign_env: string | null;
  signature_status: string | null;
  signature_sent_at: string | null;
  signature_completed_at: string | null;
  signature_error: string | null;
};

function mapRow(r: Raw): ClientContractRow {
  return {
    id: r.id,
    clientId: r.client_id,
    operationId: r.operation_id,
    label: r.label,
    monthlyValue: r.monthly_value,
    implementationFee: r.implementation_fee,
    implementationFeeDate: r.implementation_fee_date,
    implementationFeePaid: r.implementation_fee_paid,
    firstBillingDate: r.first_billing_date,
    currency: r.currency,
    reajusteNotes: r.reajuste_notes,
    startDate: r.start_date,
    endDate: r.end_date,
    paymentDayOfMonth: r.payment_day_of_month,
    status: r.status,
    notes: r.notes,
    filename: r.filename,
    mimeType: r.mime_type,
    sizeBytes: r.size_bytes,
    storagePath: r.storage_path,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    statusChangedAt: r.status_changed_at,
    zapsignDocToken: r.zapsign_doc_token,
    zapsignEnv: r.zapsign_env,
    signatureStatus: r.signature_status,
    signatureSentAt: r.signature_sent_at,
    signatureCompletedAt: r.signature_completed_at,
    signatureError: r.signature_error,
  };
}

export async function listClientContracts(
  clientId: string,
): Promise<ClientContractRow[]> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("client_contracts")
    .select(CONTRACT_SELECT)
    .eq("client_id", clientId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`listClientContracts: ${error.message}`);
  return ((data ?? []) as Raw[]).map(mapRow);
}

export async function getClientContract(
  id: string,
): Promise<ClientContractDetail | null> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("client_contracts")
    .select(CONTRACT_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`getClientContract: ${error.message}`);
  if (!data) return null;
  return mapRow(data as Raw);
}
