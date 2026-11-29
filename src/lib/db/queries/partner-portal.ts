import { createServer } from "@/lib/db/client";
import type { ClientJourneyStatus } from "@/lib/utils/client-journey-status";

export type PartnerPortalLine = {
  kind: string;
  label: string;
  period: string;
  dueAmount: number;
  paidAmount: number;
  pendingAmount: number;
};

export type PartnerPortalReferral = {
  referralId: string;
  clientId: string;
  clientName: string;
  journeyStatus: ClientJourneyStatus;
  lines: PartnerPortalLine[];
};

export type PartnerPortalSnapshot = {
  partner: { id: string; name: string } | null;
  totals: { due: number; paid: number; pending: number };
  referrals: PartnerPortalReferral[];
};

type RpcPayload = {
  partner: { id: string; name: string } | null;
  totals: { due: number; paid: number; pending: number };
  referrals: Array<{
    referralId: string;
    clientId: string;
    clientName: string;
    journeyStatus: string;
    lines: Array<{
      kind: string;
      label: string;
      period: string;
      dueAmount: number;
      paidAmount: number;
      pendingAmount: number;
    }>;
  }>;
};

function num(v: unknown): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function mapPartnerPortalPayload(raw: RpcPayload): PartnerPortalSnapshot {
  return {
    partner: raw.partner,
    totals: {
      due: num(raw.totals?.due),
      paid: num(raw.totals?.paid),
      pending: num(raw.totals?.pending),
    },
    referrals: (raw.referrals ?? []).map((r) => ({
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
      })),
    })),
  };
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
  return mapPartnerPortalPayload(data as RpcPayload);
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
  return mapPartnerPortalPayload(data as RpcPayload);
}