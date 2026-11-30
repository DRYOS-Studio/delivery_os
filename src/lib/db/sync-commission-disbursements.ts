import type { Database } from "@/lib/db/types";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServer } from "@/lib/db/client";
import {
  commissionAmountOnClientPayment,
  roundMoney2,
} from "@/lib/utils/commission-on-charge-payment";
import {
  firstDayOfMonth,
  partnerCommissionDueDateOrFallback,
} from "@/lib/utils/partner-commission-due-date";

type Db = SupabaseClient<Database>;

type CommissionCostRow = {
  id: string;
  referral_partner_id: string | null;
  commission_percent: number | string | null;
  amount: number | string | null;
  label: string;
};

type PartnerDayRow = { id: string; commission_payment_day: number | null };

/**
 * Cria ou reconcilia despesas de comissão ao registrar recebimento da cobrança.
 * Idempotente por (client_charge_id, operation_cost_id); reconhece lançamentos manuais.
 */
export async function syncCommissionDisbursementsForCharge(
  chargeId: string,
  supabase?: Db,
): Promise<void> {
  const db = supabase ?? (await createServer());

  const { data: charge, error: cErr } = await db
    .from("client_charges")
    .select(
      "id, client_id, operation_id, paid_amount, paid_at, status",
    )
    .eq("id", chargeId)
    .maybeSingle();
  if (cErr) throw new Error(`syncCommissionDisbursements: ${cErr.message}`);
  if (!charge) return;

  const paidAmount = charge.paid_amount === null ? 0 : Number(charge.paid_amount);
  const paidAt = charge.paid_at;
  if (paidAmount <= 0 || !paidAt || charge.status === "cancelada") return;
  if (!charge.operation_id) return;

  const { data: fin, error: fErr } = await db
    .from("operation_financials")
    .select("tax_rate_pct")
    .eq("operation_id", charge.operation_id)
    .maybeSingle();
  if (fErr) throw new Error(`syncCommissionDisbursements.fin: ${fErr.message}`);
  const taxRatePct =
    fin?.tax_rate_pct === null || fin?.tax_rate_pct === undefined
      ? null
      : Number(fin.tax_rate_pct);

  const { data: costs, error: costErr } = await db
    .from("operation_costs")
    .select("id, referral_partner_id, commission_percent, amount, label")
    .eq("operation_id", charge.operation_id)
    .eq("category", "comissoes")
    .is("voided_at", null)
    .lte("started_at", paidAt)
    .or(`ended_at.is.null,ended_at.gte.${paidAt}`);
  if (costErr) throw new Error(`syncCommissionDisbursements.costs: ${costErr.message}`);

  const commissionCosts = (costs ?? []) as CommissionCostRow[];
  if (commissionCosts.length === 0) return;

  const partnerIds = [
    ...new Set(
      commissionCosts
        .map((c) => c.referral_partner_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const partnerDays = new Map<string, number | null>();
  if (partnerIds.length > 0) {
    const { data: partners, error: pErr } = await db
      .from("referral_partners")
      .select("id, commission_payment_day")
      .in("id", partnerIds);
    if (pErr) throw new Error(`syncCommissionDisbursements.partners: ${pErr.message}`);
    for (const p of (partners ?? []) as PartnerDayRow[]) {
      partnerDays.set(p.id, p.commission_payment_day);
    }
  }

  const { data: existingRows, error: exErr } = await db
    .from("client_charge_disbursements")
    .select(
      "id, operation_cost_id, referral_partner_id, paid_at, amount",
    )
    .eq("client_charge_id", chargeId)
    .eq("category", "comissao");
  if (exErr) throw new Error(`syncCommissionDisbursements.existing: ${exErr.message}`);

  const byCostId = new Map<string, (typeof existingRows)[number]>();
  const byPartnerLegacy = new Map<string, (typeof existingRows)[number]>();
  for (const row of existingRows ?? []) {
    if (row.operation_cost_id) byCostId.set(row.operation_cost_id, row);
    else if (row.referral_partner_id)
      byPartnerLegacy.set(row.referral_partner_id, row);
  }

  const generatingMonth = firstDayOfMonth(paidAt);

  for (const cost of commissionCosts) {
    const pct =
      cost.commission_percent === null || cost.commission_percent === undefined
        ? null
        : Number(cost.commission_percent);
    if (!pct || pct <= 0) continue;

    const partnerId = cost.referral_partner_id;
    if (!partnerId) continue;

    const amount = roundMoney2(
      commissionAmountOnClientPayment(paidAmount, pct, taxRatePct),
    );
    if (amount <= 0) continue;

    const paymentDay = partnerDays.get(partnerId) ?? null;
    const dueDate =
      partnerCommissionDueDateOrFallback(paymentDay, generatingMonth) ??
      generatingMonth;

    const existing =
      byCostId.get(cost.id) ??
      (partnerId ? byPartnerLegacy.get(partnerId) : undefined);

    if (existing) {
      if (existing.paid_at) continue;
      const patch: Database["public"]["Tables"]["client_charge_disbursements"]["Update"] =
        {
          amount,
          due_date: dueDate,
          operation_cost_id: cost.id,
          referral_partner_id: partnerId,
          description: cost.label,
        };
      const { error } = await db
        .from("client_charge_disbursements")
        .update(patch)
        .eq("id", existing.id);
      if (error)
        throw new Error(`syncCommissionDisbursements.update: ${error.message}`);
      continue;
    }

    const insertRow: Database["public"]["Tables"]["client_charge_disbursements"]["Insert"] =
      {
        client_charge_id: chargeId,
        client_id: charge.client_id,
        category: "comissao",
        amount,
        description: cost.label,
        referral_partner_id: partnerId,
        operation_cost_id: cost.id,
        due_date: dueDate,
      };
    const { error } = await db.from("client_charge_disbursements").insert(insertRow);
    if (error?.code === "23505") continue;
    if (error)
      throw new Error(`syncCommissionDisbursements.insert: ${error.message}`);
  }
}

/** Remove despesas auto-geradas ainda não pagas ao parceiro ao desfazer recebimento. */
export async function removeAutoCommissionDisbursementsForCharge(
  chargeId: string,
  supabase?: Db,
): Promise<void> {
  const db = supabase ?? (await createServer());

  const { data: rows, error: listErr } = await db
    .from("client_charge_disbursements")
    .select("id, paid_at, operation_cost_id")
    .eq("client_charge_id", chargeId)
    .eq("category", "comissao")
    .not("operation_cost_id", "is", null);
  if (listErr) throw new Error(`removeAutoCommission: ${listErr.message}`);

  const toDelete = (rows ?? []).filter((r) => !r.paid_at).map((r) => r.id);
  if (toDelete.length === 0) return;

  const { error } = await db
    .from("client_charge_disbursements")
    .delete()
    .in("id", toDelete);
  if (error) throw new Error(`removeAutoCommission.delete: ${error.message}`);
}