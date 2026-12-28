import { createServer } from "@/lib/db/client";
import type { Database } from "@/lib/db/types";
import type { SupabaseClient } from "@supabase/supabase-js";

type Db = SupabaseClient<Database>;
import {
  type ClientChargeRow,
  CHARGE_SELECT,
  mapCharge,
  type RawCharge,
} from "@/lib/db/queries/client-charges";
import { clientChargeStatusLabel } from "@/lib/utils/client-charge-status";
import { calendarDateLocalToday } from "@/lib/utils/calendar-date";

export type AdminReceivableRow = ClientChargeRow & {
  clientName: string;
  operationName: string | null;
};

export type AdminReceivablesSummary = {
  asOfDate: string;
  monthStart: string;
  monthEnd: string;
  toReceiveThisMonth: number;
  receivedThisMonth: number;
  overdueTotal: number;
};

function monthBounds(refYm: string): { start: string; end: string } {
  const [y, m] = refYm.split("-");
  const year = Number(y);
  const month = Number(m);
  const start = `${y}-${m}-01`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const end = `${y}-${m}-${String(lastDay).padStart(2, "0")}`;
  return { start, end };
}

export async function listAdminReceivables(
  client?: Db,
  asOf: string = calendarDateLocalToday(),
): Promise<{
  rows: AdminReceivableRow[];
  summary: AdminReceivablesSummary;
}> {
  const supabase = client ?? (await createServer());
  const { start, end } = monthBounds(asOf.slice(0, 7));

  const [chargesRes, clientsRes, opsRes] = await Promise.all([
    supabase.from("client_charges").select(CHARGE_SELECT).neq("status", "cancelada"),
    supabase.from("clients").select("id, name"),
    supabase.from("operations").select("id, name"),
  ]);

  if (chargesRes.error) throw new Error(chargesRes.error.message);
  if (clientsRes.error) throw new Error(clientsRes.error.message);
  if (opsRes.error) throw new Error(opsRes.error.message);

  const clientMap = new Map(
    (clientsRes.data ?? []).map((c) => [c.id, c.name as string]),
  );
  const opMap = new Map(
    (opsRes.data ?? []).map((o) => [o.id, o.name as string]),
  );

  const charges = ((chargesRes.data ?? []) as RawCharge[]).map((r) =>
    mapCharge(r, asOf),
  );

  let toReceiveThisMonth = 0;
  let receivedThisMonth = 0;
  let overdueTotal = 0;

  const rows: AdminReceivableRow[] = charges.map((c) => {
    if (c.paidAt && c.paidAt >= start && c.paidAt <= end && (c.paidAmount ?? 0) > 0) {
      receivedThisMonth += c.paidAmount ?? 0;
    }
    if (c.dueDate >= start && c.dueDate <= end && c.openAmount > 0) {
      toReceiveThisMonth += c.openAmount;
    }
    if (c.effectiveStatus === "atrasada" && c.openAmount > 0) {
      overdueTotal += c.openAmount;
    }
    return {
      ...c,
      clientName: clientMap.get(c.clientId) ?? "—",
      operationName: c.operationId ? (opMap.get(c.operationId) ?? null) : null,
    };
  });

  rows.sort((a, b) => {
    const aLate = a.effectiveStatus === "atrasada" && a.openAmount > 0 ? 0 : 1;
    const bLate = b.effectiveStatus === "atrasada" && b.openAmount > 0 ? 0 : 1;
    if (aLate !== bLate) return aLate - bLate;
    return a.dueDate.localeCompare(b.dueDate);
  });

  return {
    rows,
    summary: {
      asOfDate: asOf,
      monthStart: start,
      monthEnd: end,
      toReceiveThisMonth,
      receivedThisMonth,
      overdueTotal,
    },
  };
}

/** Resumo de recebíveis para KPIs (sem lista nem nomes de cliente). */
export async function loadAdminReceivablesSummary(
  client?: Db,
  asOf: string = calendarDateLocalToday(),
): Promise<AdminReceivablesSummary> {
  const supabase = client ?? (await createServer());
  const { start, end } = monthBounds(asOf.slice(0, 7));

  const chargesRes = await supabase
    .from("client_charges")
    .select(CHARGE_SELECT)
    .neq("status", "cancelada");

  if (chargesRes.error) throw new Error(chargesRes.error.message);

  const charges = ((chargesRes.data ?? []) as RawCharge[]).map((r) =>
    mapCharge(r, asOf),
  );

  let toReceiveThisMonth = 0;
  let receivedThisMonth = 0;
  let overdueTotal = 0;

  for (const c of charges) {
    if (c.paidAt && c.paidAt >= start && c.paidAt <= end && (c.paidAmount ?? 0) > 0) {
      receivedThisMonth += c.paidAmount ?? 0;
    }
    if (c.dueDate >= start && c.dueDate <= end && c.openAmount > 0) {
      toReceiveThisMonth += c.openAmount;
    }
    if (c.effectiveStatus === "atrasada" && c.openAmount > 0) {
      overdueTotal += c.openAmount;
    }
  }

  return {
    asOfDate: asOf,
    monthStart: start,
    monthEnd: end,
    toReceiveThisMonth,
    receivedThisMonth,
    overdueTotal,
  };
}

export { clientChargeStatusLabel };