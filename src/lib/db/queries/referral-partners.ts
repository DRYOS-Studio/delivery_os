import { createServer } from "@/lib/db/client";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";

export type ReferralPartnerRow = {
  id: string;
  name: string;
  email: string | null;
  notes: string | null;
  profileId: string | null;
  commissionPaymentDay: number | null;
  createdAt: string;
  archivedAt: string | null;
};

type Db = SupabaseClient<Database>;

function mapRow(r: {
  id: string;
  name: string;
  email: string | null;
  notes: string | null;
  profile_id: string | null;
  commission_payment_day: number | null;
  created_at: string;
  archived_at: string | null;
}): ReferralPartnerRow {
  return {
    id: r.id,
    name: r.name,
    email: r.email,
    notes: r.notes,
    profileId: r.profile_id,
    commissionPaymentDay: r.commission_payment_day,
    createdAt: r.created_at,
    archivedAt: r.archived_at,
  };
}

export async function listReferralPartners(
  client?: Db,
): Promise<ReferralPartnerRow[]> {
  const db = client ?? (await createServer());
  const { data, error } = await db
    .from("referral_partners")
    .select(
      "id, name, email, notes, profile_id, commission_payment_day, created_at, archived_at",
    )
    .is("archived_at", null)
    .order("name");
  if (error) throw new Error(error.message);
  return (data ?? []).map(mapRow);
}

export async function getReferralPartner(
  id: string,
  client?: Db,
): Promise<ReferralPartnerRow | null> {
  const db = client ?? (await createServer());
  const { data, error } = await db
    .from("referral_partners")
    .select(
      "id, name, email, notes, profile_id, commission_payment_day, created_at, archived_at",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapRow(data) : null;
}

export type PartnerReferralLink = {
  id: string;
  clientId: string;
  clientName: string;
  operationId: string | null;
};

export async function listPartnerReferrals(
  partnerId: string,
  client?: Db,
): Promise<PartnerReferralLink[]> {
  const db = client ?? (await createServer());
  const { data, error } = await db
    .from("partner_referrals")
    .select("id, client_id, operation_id")
    .eq("partner_id", partnerId);
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  if (rows.length === 0) return [];

  const clientIds = [...new Set(rows.map((r) => r.client_id))];
  const { data: clients, error: cErr } = await db
    .from("clients")
    .select("id, name")
    .in("id", clientIds);
  if (cErr) throw new Error(cErr.message);
  const nameById = new Map((clients ?? []).map((c) => [c.id, c.name]));

  return rows.map((r) => ({
    id: r.id,
    clientId: r.client_id,
    clientName: nameById.get(r.client_id) ?? "—",
    operationId: r.operation_id,
  }));
}