import type { Database } from "@/lib/db/types";

export type ExistingDisbursementRow = {
  id: string;
  operation_cost_id: string | null;
  referral_partner_id: string | null;
  paid_at: string | null;
  client_charge_id?: string;
  commission_disbursement_kind?:
    | Database["public"]["Enums"]["commission_disbursement_kind"]
    | null;
  due_date?: string | null;
};

/** Último dia do mês de competência (YYYY-MM-01). */
export function lastDayOfCompetenceMonth(competenceMonth: string): string {
  const [y, m] = competenceMonth.split("-").map(Number);
  const year = y ?? 2000;
  const month = m ?? 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
}

/**
 * Repasse reutilizável para custo fixo no mês: prioriza linha do custo na cobrança,
 * depois legado por parceiro na cobrança, depois linha fixa do mês em outra cobrança.
 * Nunca retorna linha já paga ao parceiro.
 */
export function pickFixedCommissionDisbursement(
  costId: string,
  partnerId: string,
  chargeId: string,
  byCostOnCharge: Map<string, ExistingDisbursementRow>,
  byPartnerLegacy: Map<string, ExistingDisbursementRow>,
  fixedByCostMonth: Map<string, ExistingDisbursementRow>,
): ExistingDisbursementRow | undefined {
  const legacy = byPartnerLegacy.get(partnerId);
  if (legacy?.paid_at && !legacy.operation_cost_id) return undefined;

  const onCharge = byCostOnCharge.get(costId);
  if (onCharge?.paid_at) return fixedByCostMonth.get(costId);
  if (onCharge) return onCharge;

  if (legacy?.paid_at) return fixedByCostMonth.get(costId);
  if (legacy && !legacy.operation_cost_id) return legacy;
  if (legacy?.operation_cost_id === costId) return legacy;

  return fixedByCostMonth.get(costId);
}

export function pickPercentCommissionDisbursement(
  costId: string,
  partnerId: string,
  byCostOnCharge: Map<string, ExistingDisbursementRow>,
  byPartnerLegacy: Map<string, ExistingDisbursementRow>,
): ExistingDisbursementRow | undefined {
  const onCharge = byCostOnCharge.get(costId);
  if (onCharge && !onCharge.paid_at) return onCharge;
  const legacy = byPartnerLegacy.get(partnerId);
  if (legacy && !legacy.paid_at) return legacy;
  return undefined;
}