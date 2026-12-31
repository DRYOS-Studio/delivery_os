"use client";

import { FinancialValue } from "@/components/financial-privacy/FinancialValue";
import type { PartnerPortalCommissionRule } from "@/lib/db/queries/partner-portal";
import {
  formatPartnerCommissionMonthLabel,
  isPartnerCommissionFixedMonthly,
  isPartnerCommissionOneTime,
  partnerCommissionEndLabel,
  partnerCommissionRulePhase,
  type PartnerCommissionDisplayPick,
} from "@/lib/utils/partner-portal-commission-display";

type Props = {
  rule: PartnerPortalCommissionRule;
  todayYmd?: string;
  className?: string;
};

export function PartnerCommissionRuleLine({
  rule,
  todayYmd,
  className,
}: Props): React.JSX.Element {
  const phase = partnerCommissionRulePhase(rule, todayYmd);

  if (isPartnerCommissionFixedMonthly(rule)) {
    return (
      <span className={className}>
        Comissão fixa mensal:{" "}
        <FinancialValue kind="currency" value={rule.fixedMonthlyAmount} />
        /mês
      </span>
    );
  }

  if (isPartnerCommissionOneTime(rule)) {
    return <span className={className}>Comissão única</span>;
  }

  if (phase === "future" && rule.startedAt) {
    return (
      <span className={className}>
        Comissão a partir de {formatPartnerCommissionMonthLabel(rule.startedAt)}
      </span>
    );
  }

  if (phase === "ended" && rule.endedAt) {
    return (
      <span className={className}>
        Comissão encerrada em {formatPartnerCommissionMonthLabel(rule.endedAt)}
      </span>
    );
  }

  if (rule.commissionPercent == null) {
    return <span className={className}>Comissão não cadastrada</span>;
  }

  return (
    <span className={className}>
      <FinancialValue kind="percent" value={rule.commissionPercent} />
      {" · Comissão até "}
      {partnerCommissionEndLabel(rule.endedAt)}
    </span>
  );
}

export function PartnerCommissionSummaryLine({
  pick,
  todayYmd,
  className,
}: {
  pick: PartnerCommissionDisplayPick;
  todayYmd?: string;
  className?: string;
}): React.JSX.Element | null {
  if (pick.kind === "none") return null;
  if (pick.kind === "multiple") {
    return (
      <span className={className}>Mais de uma comissão</span>
    );
  }
  return (
    <PartnerCommissionRuleLine
      rule={pick.rule}
      {...(todayYmd !== undefined ? { todayYmd } : {})}
      {...(className !== undefined ? { className } : {})}
    />
  );
}