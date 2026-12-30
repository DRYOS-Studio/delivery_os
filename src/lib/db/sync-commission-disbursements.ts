import type { Database } from "@/lib/db/types";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServer } from "@/lib/db/client";
import { loadPartnerCommissionRulesV2Activated } from "@/lib/db/partner-commission-settings";
import {
  isAutoFixedMonthlyCommissionCost,
  isAutoPercentCommissionCost,
} from "@/lib/utils/operation-cost-commission-mode";
import {
  commissionAmountOnClientPayment,
  roundMoney2,
} from "@/lib/utils/commission-on-charge-payment";
import {
  firstDayOfMonth,
  partnerCommissionDueDateOrFallback,
} from "@/lib/utils/partner-commission-due-date";
import { shouldAutoUpdateUnpaidDisbursementAmount } from "@/lib/utils/partner-commission-rules";

type Db = SupabaseClient<Database>;

type CommissionCostRow = {
  id: string;
  referral_partner_id: string | null;
  commission_percent: number | string | null;
  amount: number | string | null;
  label: string;
  commission_mode: Database["public"]["Enums"]["operation_cost_commission_mode"] | null;
};

type PartnerDayRow = { id: string; commission_payment_day: number | null };

type ChargeRow = {
  id: string;
  client_id: string;
  operation_id: string | null;
  paid_amount: number | string | null;
  paid_at: string | null;
  status: string;
  charge_type: string;
  competence: string;
};

/**
 * Cria ou reconcilia despesas de comissão ao registrar recebimento da cobrança.
 * Idempotente por (client_charge_id, operation_cost_id) para %; por (operation_cost_id, competência) para fixo.
 */
export async function syncCommissionDisbursementsForCharge(
  chargeId: string,
  supabase?: Db,
): Promise<void> {
  const db = supabase ?? (await createServer());
  const rulesV2Activated = await loadPartnerCommissionRulesV2Activated(db);

  const { data: charge, error: cErr } = await db
    .from("client_charges")
    .select(
      "id, client_id, operation_id, paid_amount, paid_at, status, charge_type, competence",
    )
    .eq("id", chargeId)
    .maybeSingle();
  if (cErr) throw new Error(`syncCommissionDisbursements: ${cErr.message}`);
  if (!charge) return;

  const ch = charge as ChargeRow;
  const paidAmount = ch.paid_amount === null ? 0 : Number(ch.paid_amount);
  const paidAt = ch.paid_at;
  if (paidAmount <= 0 || !paidAt || ch.status === "cancelada") return;
  if (!ch.operation_id) return;

  const competenceMonth = firstDayOfMonth(ch.competence);

  const { data: costs, error: costErr } = await db
    .from("operation_costs")
    .select(
      "id, referral_partner_id, commission_percent, amount, label, commission_mode",
    )
    .eq("operation_id", ch.operation_id)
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
      "id, operation_cost_id, referral_partner_id, paid_at, amount, due_date, charge_competence_month, commission_disbursement_kind",
    )
    .eq("client_charge_id", chargeId)
    .eq("category", "comissao");
  if (exErr) throw new Error(`syncCommissionDisbursements.existing: ${exErr.message}`);

  const byCostOnCharge = new Map<string, (typeof existingRows)[number]>();
  const byPartnerLegacy = new Map<string, (typeof existingRows)[number]>();
  for (const row of existingRows ?? []) {
    if (row.operation_cost_id) byCostOnCharge.set(row.operation_cost_id, row);
    else if (row.referral_partner_id)
      byPartnerLegacy.set(row.referral_partner_id, row);
  }

  const { data: fixedRowsSameMonth, error: fixErr } = await db
    .from("client_charge_disbursements")
    .select(
      "id, operation_cost_id, referral_partner_id, paid_at, amount, due_date, client_charge_id, charge_competence_month",
    )
    .eq("category", "comissao")
    .eq("commission_disbursement_kind", "fixed_monthly")
    .eq("charge_competence_month", competenceMonth)
    .in(
      "operation_cost_id",
      commissionCosts.map((c) => c.id),
    );
  if (fixErr) throw new Error(`syncCommissionDisbursements.fixedMonth: ${fixErr.message}`);

  const fixedByCostMonth = new Map<string, (typeof fixedRowsSameMonth)[number]>();
  for (const row of fixedRowsSameMonth ?? []) {
    if (row.operation_cost_id) fixedByCostMonth.set(row.operation_cost_id, row);
  }

  const generatingMonth = firstDayOfMonth(paidAt);
  const allowAutoAmountUpdate =
    shouldAutoUpdateUnpaidDisbursementAmount(rulesV2Activated);

  for (const cost of commissionCosts) {
    const partnerId = cost.referral_partner_id;
    if (!partnerId) continue;

    const shape = {
      category: "comissoes" as const,
      commissionPercent:
        cost.commission_percent === null || cost.commission_percent === undefined
          ? null
          : Number(cost.commission_percent),
      amount:
        cost.amount === null || cost.amount === undefined
          ? null
          : Number(cost.amount),
      commissionMode: cost.commission_mode ?? null,
    };

    const paymentDay = partnerDays.get(partnerId) ?? null;
    const dueDate =
      partnerCommissionDueDateOrFallback(paymentDay, generatingMonth) ??
      generatingMonth;

    if (isAutoFixedMonthlyCommissionCost(shape)) {
      if (ch.charge_type !== "mensalidade" || ch.status !== "paga") continue;

      const amount = roundMoney2(shape.amount ?? 0);
      if (amount <= 0) continue;

      const existingFixed = fixedByCostMonth.get(cost.id);
      const existingOnCharge = byCostOnCharge.get(cost.id);

      const existing = existingFixed ?? existingOnCharge;

      if (existing) {
        if (existing.paid_at) continue;
        const patch: Database["public"]["Tables"]["client_charge_disbursements"]["Update"] =
          {
            operation_cost_id: cost.id,
            referral_partner_id: partnerId,
            description: cost.label,
            commission_disbursement_kind: "fixed_monthly",
            charge_competence_month: competenceMonth,
          };
        if (allowAutoAmountUpdate) {
          patch.amount = amount;
        }
        if (!existingFixed || existingFixed.client_charge_id !== chargeId) {
          patch.client_charge_id = chargeId;
        }
        if (allowAutoAmountUpdate || existing.due_date === null) {
          patch.due_date = dueDate;
        }
        const { error } = await db
          .from("client_charge_disbursements")
          .update(patch)
          .eq("id", existing.id);
        if (error)
          throw new Error(`syncCommissionDisbursements.updateFixed: ${error.message}`);
        continue;
      }

      const insertRow: Database["public"]["Tables"]["client_charge_disbursements"]["Insert"] =
        {
          client_charge_id: chargeId,
          client_id: ch.client_id,
          category: "comissao",
          amount,
          description: cost.label,
          referral_partner_id: partnerId,
          operation_cost_id: cost.id,
          due_date: dueDate,
          commission_disbursement_kind: "fixed_monthly",
          charge_competence_month: competenceMonth,
        };
      const { error } = await db
        .from("client_charge_disbursements")
        .insert(insertRow);
      if (error?.code === "23505") continue;
      if (error)
        throw new Error(`syncCommissionDisbursements.insertFixed: ${error.message}`);
      continue;
    }

    if (!isAutoPercentCommissionCost(shape)) continue;

    const pct = shape.commissionPercent ?? 0;
    if (pct <= 0) continue;

    const amount = roundMoney2(
      commissionAmountOnClientPayment(paidAmount, pct, null, {
        rulesV2Activated,
      }),
    );
    if (amount <= 0) continue;

    const existing =
      byCostOnCharge.get(cost.id) ??
      (partnerId ? byPartnerLegacy.get(partnerId) : undefined);

    if (existing) {
      if (existing.paid_at) continue;
      const patch: Database["public"]["Tables"]["client_charge_disbursements"]["Update"] =
        {
          operation_cost_id: cost.id,
          referral_partner_id: partnerId,
          description: cost.label,
          commission_disbursement_kind: "percent",
          charge_competence_month: competenceMonth,
        };
      if (allowAutoAmountUpdate) {
        patch.amount = amount;
        patch.due_date = dueDate;
      }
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
        client_id: ch.client_id,
        category: "comissao",
        amount,
        description: cost.label,
        referral_partner_id: partnerId,
        operation_cost_id: cost.id,
        due_date: dueDate,
        commission_disbursement_kind: "percent",
        charge_competence_month: competenceMonth,
      };
    const { error } = await db.from("client_charge_disbursements").insert(insertRow);
    if (error?.code === "23505") continue;
    if (error)
      throw new Error(`syncCommissionDisbursements.insert: ${error.message}`);
  }
}

async function operationHasPaidMensalidadeInCompetence(
  db: Db,
  operationId: string | null,
  competenceMonth: string,
): Promise<boolean> {
  if (!operationId) return false;
  const monthEnd = competenceMonth.slice(0, 8) + "28";
  const { count, error } = await db
    .from("client_charges")
    .select("id", { count: "exact", head: true })
    .eq("operation_id", operationId)
    .eq("charge_type", "mensalidade")
    .eq("status", "paga")
    .gte("competence", competenceMonth)
    .lte("competence", monthEnd);
  if (error) throw new Error(`removeAutoCommission.paidMensalidade: ${error.message}`);
  return (count ?? 0) > 0;
}

/** Remove despesas auto-geradas ainda não pagas ao parceiro ao desfazer recebimento. */
export async function removeAutoCommissionDisbursementsForCharge(
  chargeId: string,
  supabase?: Db,
): Promise<void> {
  const db = supabase ?? (await createServer());

  const { data: charge, error: cErr } = await db
    .from("client_charges")
    .select("competence, operation_id")
    .eq("id", chargeId)
    .maybeSingle();
  if (cErr) throw new Error(`removeAutoCommission: ${cErr.message}`);
  if (!charge) return;

  const competenceMonth = firstDayOfMonth(charge.competence);
  const stillPaidInMonth = await operationHasPaidMensalidadeInCompetence(
    db,
    charge.operation_id,
    competenceMonth,
  );

  const { data: rows, error: listErr } = await db
    .from("client_charge_disbursements")
    .select(
      "id, paid_at, operation_cost_id, commission_disbursement_kind",
    )
    .eq("client_charge_id", chargeId)
    .eq("category", "comissao")
    .not("operation_cost_id", "is", null);
  if (listErr) throw new Error(`removeAutoCommission: ${listErr.message}`);

  const toDelete = (rows ?? [])
    .filter((r) => {
      if (r.paid_at) return false;
      if (
        r.commission_disbursement_kind === "fixed_monthly" &&
        stillPaidInMonth
      ) {
        return false;
      }
      return true;
    })
    .map((r) => r.id);

  if (toDelete.length === 0) return;

  const { error } = await db
    .from("client_charge_disbursements")
    .delete()
    .in("id", toDelete);
  if (error) throw new Error(`removeAutoCommission.delete: ${error.message}`);
}