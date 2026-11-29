import { createServer } from "@/lib/db/client";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";

export type ChargeDisbursementCategory = "comissao" | "outros";

export type ClientChargeDisbursementRow = {
  id: string;
  clientChargeId: string;
  clientId: string;
  category: ChargeDisbursementCategory;
  amount: number;
  description: string | null;
  referralPartnerId: string | null;
  partnerName: string | null;
  paidAt: string | null;
};

type Db = SupabaseClient<Database>;

type RawRow = {
  id: string;
  client_charge_id: string;
  client_id: string;
  category: ChargeDisbursementCategory;
  amount: number;
  description: string | null;
  referral_partner_id: string | null;
  paid_at: string | null;
  referral_partners: { name: string } | null;
};

function mapRow(r: RawRow): ClientChargeDisbursementRow {
  return {
    id: r.id,
    clientChargeId: r.client_charge_id,
    clientId: r.client_id,
    category: r.category,
    amount: r.amount,
    description: r.description,
    referralPartnerId: r.referral_partner_id,
    partnerName: r.referral_partners?.name ?? null,
    paidAt: r.paid_at,
  };
}

export async function listClientChargeDisbursementsForClient(
  clientId: string,
  client?: Db,
): Promise<ClientChargeDisbursementRow[]> {
  const db = client ?? (await createServer());
  const { data, error } = await db
    .from("client_charge_disbursements")
    .select(
      "id, client_charge_id, client_id, category, amount, description, referral_partner_id, paid_at, referral_partners(name)",
    )
    .eq("client_id", clientId);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as RawRow[]).map(mapRow);
}

export async function listDisbursementsByChargeIds(
  chargeIds: string[],
  client?: Db,
): Promise<ClientChargeDisbursementRow[]> {
  if (chargeIds.length === 0) return [];
  const db = client ?? (await createServer());
  const { data, error } = await db
    .from("client_charge_disbursements")
    .select(
      "id, client_charge_id, client_id, category, amount, description, referral_partner_id, paid_at, referral_partners(name)",
    )
    .in("client_charge_id", chargeIds);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as RawRow[]).map(mapRow);
}