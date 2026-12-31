import { createServer } from "@/lib/db/client";

export type ClientContractSignerRow = {
  id: string;
  contractId: string;
  role: "dryos" | "client";
  name: string;
  email: string | null;
  signUrl: string;
  status: string;
  signedAt: string | null;
  orderGroup: number | null;
};

type Raw = {
  id: string;
  contract_id: string;
  role: "dryos" | "client";
  name: string;
  email: string | null;
  sign_url: string;
  status: string;
  signed_at: string | null;
  order_group: number | null;
};

export async function listClientContractSigners(
  contractId: string,
): Promise<ClientContractSignerRow[]> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("client_contract_signers")
    .select(
      "id, contract_id, role, name, email, sign_url, status, signed_at, order_group",
    )
    .eq("contract_id", contractId)
    .order("order_group", { ascending: true });
  if (error) throw new Error(`listClientContractSigners: ${error.message}`);
  return ((data ?? []) as Raw[]).map((r) => ({
    id: r.id,
    contractId: r.contract_id,
    role: r.role,
    name: r.name,
    email: r.email,
    signUrl: r.sign_url,
    status: r.status,
    signedAt: r.signed_at,
    orderGroup: r.order_group,
  }));
}