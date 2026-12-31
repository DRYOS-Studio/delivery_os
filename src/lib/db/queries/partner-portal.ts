import { createServer } from "@/lib/db/client";
import type { ClientJourneyStatus } from "@/lib/utils/client-journey-status";

export type PartnerPortalLine = {
  kind: string;
  label: string;
  period: string;
  dueAmount: number;
  paidAmount: number;
  pendingAmount: number;
  dueDate: string | null;
  /** Data em que a DRYOS pagou o parceiro (despesa do recebimento ou ajuste manual). */
  paidAt: string | null;
};

export type PartnerPortalCommissionRule = {
  costId: string;
  label: string;
  mode: string;
  commissionPercent: number | null;
  fixedMonthlyAmount: number | null;
  headline: string;
};

export type PartnerPortalReferral = {
  referralId: string;
  clientId: string;
  clientName: string;
  journeyStatus: ClientJourneyStatus;
  lines: PartnerPortalLine[];
  /** Linha única de resumo (extensão RPC); omitida sem migration. */
  commissionHeadline?: string | null;
  commissionRules?: PartnerPortalCommissionRule[];
};

export type PartnerPortalSnapshot = {
  partner: {
    id: string;
    name: string;
    commissionPaymentDay: number | null;
  } | null;
  totals: { due: number; paid: number; pending: number };
  nextPayment: { date: string | null; total: number };
  /** Soma mensal estimada das regras vigentes (extensão RPC). */
  recurringCommissionEstimate?: number | null;
  referrals: PartnerPortalReferral[];
};

export type PartnerPortalRpcPayload = {
  partner: {
    id: string;
    name: string;
    commissionPaymentDay?: number | null;
  } | null;
  totals: { due: number; paid: number; pending: number };
  nextPayment?: { date: string | null; total: number };
  recurringCommissionEstimate?: number | null;
  referrals: Array<{
    referralId: string;
    clientId: string;
    clientName: string;
    journeyStatus: string;
    commissionHeadline?: string | null;
    commissionRules?: Array<{
      costId: string;
      label: string;
      mode: string;
      commissionPercent?: number | null;
      fixedMonthlyAmount?: number | null;
      headline: string;
    }>;
    lines: Array<{
      kind: string;
      label: string;
      period: string;
      dueAmount: number;
      paidAmount: number;
      pendingAmount: number;
      dueDate?: string | null;
      paidAt?: string | null;
    }>;
  }>;
};

function isoDate(v: unknown): string | null {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  return v;
}

function num(v: unknown): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

export function mapPartnerPortalPayload(raw: PartnerPortalRpcPayload): PartnerPortalSnapshot {
  const snapshot: PartnerPortalSnapshot = {
    partner: raw.partner
      ? {
          id: raw.partner.id,
          name: raw.partner.name,
          commissionPaymentDay:
            raw.partner.commissionPaymentDay === null ||
            raw.partner.commissionPaymentDay === undefined
              ? null
              : Number(raw.partner.commissionPaymentDay),
        }
      : null,
    totals: {
      due: num(raw.totals?.due),
      paid: num(raw.totals?.paid),
      pending: num(raw.totals?.pending),
    },
    nextPayment: {
      date: isoDate(raw.nextPayment?.date),
      total: num(raw.nextPayment?.total),
    },
    referrals: (raw.referrals ?? []).map((r) => {
      const referral: PartnerPortalReferral = {
        referralId: r.referralId,
        clientId: r.clientId,
        clientName: r.clientName,
        journeyStatus: r.journeyStatus as ClientJourneyStatus,
        lines: (r.lines ?? []).map((l) => ({
          kind: l.kind,
          label: l.label,
          period: l.period,
          dueAmount: num(l.dueAmount),
          paidAmount: num(l.paidAmount),
          pendingAmount: num(l.pendingAmount),
          dueDate: isoDate(l.dueDate),
          paidAt: isoDate(l.paidAt),
        })),
      };
      if (r.commissionHeadline !== undefined) {
        referral.commissionHeadline = r.commissionHeadline;
      }
      if (r.commissionRules) {
        referral.commissionRules = r.commissionRules.map((rule) => ({
          costId: rule.costId,
          label: rule.label,
          mode: rule.mode,
          commissionPercent:
            rule.commissionPercent === null ||
            rule.commissionPercent === undefined
              ? null
              : num(rule.commissionPercent),
          fixedMonthlyAmount:
            rule.fixedMonthlyAmount === null ||
            rule.fixedMonthlyAmount === undefined
              ? null
              : num(rule.fixedMonthlyAmount),
          headline: rule.headline,
        }));
      }
      return referral;
    }),
  };
  if (raw.recurringCommissionEstimate !== undefined) {
    snapshot.recurringCommissionEstimate = num(raw.recurringCommissionEstimate);
  }
  return snapshot;
}

export async function fetchPartnerPortalSnapshot(
  monthsBack = 12,
): Promise<PartnerPortalSnapshot | null> {
  const supabase = await createServer();
  const { data, error } = await supabase.rpc("partner_portal_snapshot", {
    p_months_back: monthsBack,
  });
  if (error) {
    throw new Error(`partner_portal_snapshot: ${error.message}`);
  }
  if (!data || typeof data !== "object") {
    return null;
  }
  return mapPartnerPortalPayload(data as PartnerPortalRpcPayload);
}

export async function fetchPartnerPortalSnapshotForAdmin(
  partnerId: string,
  monthsBack = 12,
): Promise<PartnerPortalSnapshot | null> {
  const supabase = await createServer();
  const { data, error } = await supabase.rpc("partner_portal_snapshot_for_admin", {
    p_partner_id: partnerId,
    p_months_back: monthsBack,
  });
  if (error) {
    throw new Error(`partner_portal_snapshot_for_admin: ${error.message}`);
  }
  if (!data || typeof data !== "object") {
    return null;
  }
  return mapPartnerPortalPayload(data as PartnerPortalRpcPayload);
}