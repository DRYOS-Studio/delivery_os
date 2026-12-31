import type { PartnerPortalCommissionRule } from "@/lib/db/queries/partner-portal";
import { financeCalendarToday } from "@/lib/utils/calendar-date";

export type PartnerCommissionRulePhase = "active" | "future" | "ended";

export type PartnerCommissionDisplayPick =
  | { kind: "rule"; rule: PartnerPortalCommissionRule }
  | { kind: "multiple" }
  | { kind: "none" };

function monthKey(ymd: string): string {
  return ymd.slice(0, 7);
}

export function partnerCommissionRulePhase(
  rule: PartnerPortalCommissionRule,
  todayYmd: string = financeCalendarToday(),
): PartnerCommissionRulePhase {
  const todayMonth = monthKey(todayYmd);
  const startMonth = rule.startedAt ? monthKey(rule.startedAt) : null;
  const endMonth = rule.endedAt ? monthKey(rule.endedAt) : null;
  if (startMonth && startMonth > todayMonth) return "future";
  if (endMonth && endMonth < todayMonth) return "ended";
  return "active";
}

export function formatPartnerCommissionMonthLabel(ymd: string): string {
  return `${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`;
}

export function partnerCommissionEndLabel(endedAt: string | null): string {
  if (!endedAt) return "Sem data final definida";
  return formatPartnerCommissionMonthLabel(endedAt);
}

/** Escolhe a regra para a linha resumida do cliente (vigente > futura > encerrada). */
export function pickPartnerCommissionDisplayRule(
  rules: PartnerPortalCommissionRule[] | undefined,
  todayYmd: string = financeCalendarToday(),
): PartnerCommissionDisplayPick {
  if (!rules || rules.length === 0) return { kind: "none" };
  const active = rules.filter(
    (r) => partnerCommissionRulePhase(r, todayYmd) === "active",
  );
  if (active.length === 1) return { kind: "rule", rule: active[0]! };
  if (active.length > 1) return { kind: "multiple" };

  const future = rules
    .filter((r) => partnerCommissionRulePhase(r, todayYmd) === "future")
    .sort((a, b) =>
      (a.startedAt ?? "").localeCompare(b.startedAt ?? "", "pt-BR"),
    );
  if (future[0]) return { kind: "rule", rule: future[0] };

  const ended = rules
    .filter((r) => partnerCommissionRulePhase(r, todayYmd) === "ended")
    .sort((a, b) =>
      (b.endedAt ?? "").localeCompare(a.endedAt ?? "", "pt-BR"),
    );
  if (ended[0]) return { kind: "rule", rule: ended[0] };

  return { kind: "none" };
}

export function isPartnerCommissionFixedMonthly(
  rule: PartnerPortalCommissionRule,
): boolean {
  return rule.mode === "fixed_monthly";
}

export function isPartnerCommissionOneTime(
  rule: PartnerPortalCommissionRule,
): boolean {
  return rule.recurrence === "unica";
}