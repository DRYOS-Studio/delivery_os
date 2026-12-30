import type { Database } from "@/lib/db/types";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServer } from "@/lib/db/client";
import { withPartnerCommissionSyncLock } from "@/lib/db/partner-commission-sync-lock";
import {
  loadPartnerCommissionRulesContext,
  loadPartnerCommissionRulesV2Activated,
} from "@/lib/db/partner-commission-settings";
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
import {
  lastDayOfCompetenceMonth,
  pickFixedCommissionDisbursement,
  pickPercentCommissionDisbursement,
  type ExistingDisbursementRow,
} from "@/lib/utils/sync-commission-disbursement-match";
import {
  type PartnerCommissionRulesContext,
  shouldAutoUpdateUnpaidDisbursementAmount,
} from "@/lib/utils/partner-commission-rules";
import { clientChargeNetDue } from "@/lib/utils/client-charge-amount";

type Db = SupabaseClient<Database>;

type CommissionCostRow = {
  id: string;
  referral_partner_id: string | null;
  commission_percent: number | string | null;
  amount: number | string | null;
  label: string;
  recurrence: string;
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
  amount: number | string;
  discount_amount: number | string | null;
};

function mensalidadeFullyPaid(ch: ChargeRow): boolean {
  if (ch.charge_type !== "mensalidade" || ch.status !== "paga") return false;
  const paid = ch.paid_amount === null ? 0 : Number(ch.paid_amount);
  const net = clientChargeNetDue(
    Number(ch.amount),
    Number(ch.discount_amount ?? 0),
  );
  return paid > 0 && paid + 0.001 >= net;
}

async function recalculatePendingForCostIfActivated(
  db: Db,
  costId: string,
  commissionRules: PartnerCommissionRulesContext,
): Promise<void> {
  if (!commissionRules.rulesV2Activated) return;
  const { error } = await db.rpc(
    "recalculate_pending_partner_commission_disbursements_for_cost",
    { p_cost_id: costId },
  );
  if (error?.code === "42883") return;
  if (error) {
    throw new Error(
      `recalculate_pending_partner_commission_disbursements_for_cost: ${error.message}`,
    );
  }
}

/**
 * Cria ou reconcilia despesas de comissão ao registrar recebimento da cobrança.
 * Idempotente por (client_charge_id, operation_cost_id) para %; por (operation_cost_id, competência) para fixo.
 */
export async function syncCommissionDisbursementsForCharge(
  chargeId: string,
  supabase?: Db,
): Promise<void> {
  const db = supabase ?? (await createServer());
  await withPartnerCommissionSyncLock(db, async () => {
    const commissionRules = await loadPartnerCommissionRulesContext(db);
    await syncCommissionDisbursementsForChargeInner(
      chargeId,
      db,
      commissionRules,
    );
  });
}

async function syncCommissionDisbursementsForChargeInner(
  chargeId: string,
  db: Db,
  commissionRules: PartnerCommissionRulesContext,
): Promise<void> {
  const { data: charge, error: cErr } = await db
    .from("client_charges")
    .select(
      "id, client_id, operation_id, paid_amount, paid_at, status, charge_type, competence, amount, discount_amount",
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
      "id, referral_partner_id, commission_percent, amount, label, commission_mode, recurrence",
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
      "id, operation_cost_id, referral_partner_id, paid_at, amount, due_date, charge_competence_month, commission_disbursement_kind, client_charge_id",
    )
    .eq("client_charge_id", chargeId)
    .eq("category", "comissao");
  if (exErr) throw new Error(`syncCommissionDisbursements.existing: ${exErr.message}`);

  const byCostOnCharge = new Map<string, ExistingDisbursementRow>();
  const byPartnerLegacy = new Map<string, ExistingDisbursementRow>();
  for (const row of existingRows ?? []) {
    const mapped: ExistingDisbursementRow = {
      id: row.id,
      operation_cost_id: row.operation_cost_id,
      referral_partner_id: row.referral_partner_id,
      paid_at: row.paid_at,
      client_charge_id: row.client_charge_id,
      commission_disbursement_kind: row.commission_disbursement_kind,
    };
    if (row.operation_cost_id) byCostOnCharge.set(row.operation_cost_id, mapped);
    else if (row.referral_partner_id)
      byPartnerLegacy.set(row.referral_partner_id, mapped);
  }

  const costIds = commissionCosts.map((c) => c.id);
  const { data: fixedRowsSameMonth, error: fixErr } = await db
    .from("client_charge_disbursements")
    .select(
      "id, operation_cost_id, referral_partner_id, paid_at, amount, due_date, client_charge_id, charge_competence_month, commission_disbursement_kind",
    )
    .eq("category", "comissao")
    .eq("charge_competence_month", competenceMonth)
    .in("operation_cost_id", costIds);
  if (fixErr) throw new Error(`syncCommissionDisbursements.fixedMonth: ${fixErr.message}`);

  const fixedByCostMonth = new Map<string, ExistingDisbursementRow>();
  for (const row of fixedRowsSameMonth ?? []) {
    if (!row.operation_cost_id) continue;
    const mapped: ExistingDisbursementRow = {
      id: row.id,
      operation_cost_id: row.operation_cost_id,
      referral_partner_id: row.referral_partner_id,
      paid_at: row.paid_at,
      client_charge_id: row.client_charge_id,
      commission_disbursement_kind: row.commission_disbursement_kind,
    };
    fixedByCostMonth.set(row.operation_cost_id, mapped);
  }

  const generatingMonth = firstDayOfMonth(paidAt);
  const allowAutoAmountUpdate = shouldAutoUpdateUnpaidDisbursementAmount(
    commissionRules.rulesV2Activated,
  );

  for (const cost of commissionCosts) {
    const partnerId = cost.referral_partner_id;
    if (!partnerId) continue;
    if (cost.recurrence !== "mensal") continue;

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

    const isFixed = isAutoFixedMonthlyCommissionCost(shape);
    if (isFixed && !commissionRules.rulesV2Activated) continue;

    if (isFixed) {
      if (!mensalidadeFullyPaid(ch)) {
        const loose = pickFixedCommissionDisbursement(
          cost.id,
          partnerId,
          chargeId,
          byCostOnCharge,
          byPartnerLegacy,
          fixedByCostMonth,
        );
        if (loose && !loose.paid_at) {
          await db.from("client_charge_disbursements").delete().eq("id", loose.id);
        }
        continue;
      }

      const amount = roundMoney2(shape.amount ?? 0);
      if (amount <= 0) continue;

      const existing = pickFixedCommissionDisbursement(
        cost.id,
        partnerId,
        chargeId,
        byCostOnCharge,
        byPartnerLegacy,
        fixedByCostMonth,
      );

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
        if (existing.client_charge_id !== chargeId) {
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
      commissionAmountOnClientPayment(paidAmount, pct, null, commissionRules),
    );
    if (amount <= 0) continue;

    const existing = pickPercentCommissionDisbursement(
      cost.id,
      partnerId,
      byCostOnCharge,
      byPartnerLegacy,
    );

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

    const paidOnChargeBlocksNew = [...byPartnerLegacy.values(), ...byCostOnCharge.values()].some(
      (r) => r.paid_at !== null,
    );
    if (paidOnChargeBlocksNew && byPartnerLegacy.has(partnerId)) continue;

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

/** Reconcilia pendentes após edição do custo (modo/valor). */
export async function syncPendingDisbursementsAfterCostChange(
  operationCostId: string,
  supabase?: Db,
): Promise<void> {
  const db = supabase ?? (await createServer());
  const commissionRules = await loadPartnerCommissionRulesContext(db);
  if (!commissionRules.rulesV2Activated) return;
  await withPartnerCommissionSyncLock(db, async () => {
    await recalculatePendingForCostIfActivated(
      db,
      operationCostId,
      commissionRules,
    );
  });
}

async function findPaidMensalidadeChargeInCompetence(
  db: Db,
  operationId: string | null,
  competenceMonth: string,
  excludeChargeId?: string,
): Promise<{ id: string } | null> {
  if (!operationId) return null;
  const monthEnd = lastDayOfCompetenceMonth(competenceMonth);
  const { data, error } = await db
    .from("client_charges")
    .select("id, amount, discount_amount, paid_amount, charge_type, status")
    .eq("operation_id", operationId)
    .eq("charge_type", "mensalidade")
    .eq("status", "paga")
    .gte("competence", competenceMonth)
    .lte("competence", monthEnd);
  if (error) throw new Error(`removeAutoCommission.paidMensalidade: ${error.message}`);
  for (const row of data ?? []) {
    if (excludeChargeId && row.id === excludeChargeId) continue;
    const ch = row as ChargeRow;
    if (mensalidadeFullyPaid(ch)) return { id: row.id };
  }
  return null;
}

/** Remove despesas auto-geradas ainda não pagas ao parceiro ao desfazer recebimento. */
export async function removeAutoCommissionDisbursementsForCharge(
  chargeId: string,
  supabase?: Db,
): Promise<void> {
  const db = supabase ?? (await createServer());
  await withPartnerCommissionSyncLock(db, async () => {
    const { data: charge, error: cErr } = await db
      .from("client_charges")
      .select(
        "competence, operation_id, charge_type, status, amount, discount_amount, paid_amount",
      )
      .eq("id", chargeId)
      .maybeSingle();
    if (cErr) throw new Error(`removeAutoCommission: ${cErr.message}`);
    if (!charge) return;

    const competenceMonth = firstDayOfMonth(charge.competence);
    const alternateMensalidade = await findPaidMensalidadeChargeInCompetence(
      db,
      charge.operation_id,
      competenceMonth,
      chargeId,
    );

    const { data: rows, error: listErr } = await db
      .from("client_charge_disbursements")
      .select(
        "id, paid_at, operation_cost_id, commission_disbursement_kind, client_charge_id, charge_competence_month",
      )
      .eq("client_charge_id", chargeId)
      .eq("category", "comissao");
    if (listErr) throw new Error(`removeAutoCommission: ${listErr.message}`);

    const toDelete: string[] = [];
    const toMove: { id: string; targetChargeId: string }[] = [];

    for (const r of rows ?? []) {
      if (r.paid_at) continue;
      if (r.commission_disbursement_kind === "fixed_monthly") {
        if (alternateMensalidade) {
          toMove.push({ id: r.id, targetChargeId: alternateMensalidade.id });
        } else {
          toDelete.push(r.id);
        }
        continue;
      }
      if (r.operation_cost_id) toDelete.push(r.id);
    }

    for (const mv of toMove) {
      const { error } = await db
        .from("client_charge_disbursements")
        .update({ client_charge_id: mv.targetChargeId })
        .eq("id", mv.id);
      if (error?.code === "23505") {
        toDelete.push(mv.id);
        continue;
      }
      if (error) throw new Error(`removeAutoCommission.move: ${error.message}`);
    }

    if (toDelete.length === 0) return;

    const { error } = await db
      .from("client_charge_disbursements")
      .delete()
      .in("id", toDelete);
    if (error) throw new Error(`removeAutoCommission.delete: ${error.message}`);
  });
}