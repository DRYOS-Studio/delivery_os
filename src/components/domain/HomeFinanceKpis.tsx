import Link from "next/link";
import { MetricCard } from "@/components/ui/MetricCard";
import { loadDreCompetenceSummary } from "@/lib/db/queries/dre-competence-summary";
import { loadRealCashFlowSummary } from "@/lib/db/queries/real-cash-flow-summary";
import { FinancialGoalShortLabel } from "@/components/financial-privacy/FinancialGoalShortLabel";
import { FinancialValue } from "@/components/financial-privacy/FinancialValue";
import type { DreCompetenceSummary } from "@/lib/utils/dre-competence";
import type { RealCashFlowSummary } from "@/lib/utils/real-cash-flow";

type DisplayProps = {
  cashFlow: RealCashFlowSummary & { asOf: string };
  dre: DreCompetenceSummary;
  overdueCount: number;
};

function FinanceMetricLink({
  href,
  label,
  value,
  hint,
  variant,
}: {
  href: string;
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  variant?: "critical";
}) {
  return (
    <Link
      href={href}
      className="block rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage/60"
    >
      <MetricCard
        label={label}
        value={value}
        {...(hint ? { hint } : {})}
        {...(variant ? { variant } : {})}
      />
    </Link>
  );
}

export function HomeFinanceKpisDisplay({
  cashFlow,
  dre,
  overdueCount,
}: DisplayProps) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 gap-3 max-w-4xl">
      <FinanceMetricLink
        href="/admin/financeiro"
        label="Caixa hoje"
        value={<FinancialValue kind="currency" value={cashFlow.balance} />}
      />
      <FinanceMetricLink
        href="/admin/financeiro"
        label="Lucro líquido do mês"
        value={<FinancialValue kind="currency" value={dre.netProfit} />}
        hint={<FinancialGoalShortLabel value={dre.monthlyProfitGoal} />}
        {...(dre.netProfit < 0 ? { variant: "critical" as const } : {})}
      />
      <Link
        href="/tasks?filter=open"
        className="block rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage/60"
      >
        <MetricCard
          label="Atrasadas"
          value={overdueCount}
          {...(overdueCount > 0 ? { variant: "critical" as const } : {})}
        />
      </Link>
    </div>
  );
}

export async function HomeFinanceKpis({
  asOf,
  competenceYm,
  overdueCount,
}: {
  asOf: string;
  competenceYm: string;
  overdueCount: number;
}) {
  const [cashFlow, dre] = await Promise.all([
    loadRealCashFlowSummary(asOf),
    loadDreCompetenceSummary(competenceYm),
  ]);

  return (
    <HomeFinanceKpisDisplay
      cashFlow={cashFlow}
      dre={dre}
      overdueCount={overdueCount}
    />
  );
}

export function HomeFinanceKpisSkeleton() {
  return (
    <div
      className="grid grid-cols-2 md:grid-cols-3 gap-3 max-w-4xl animate-pulse"
      aria-hidden
    >
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-[88px] rounded bg-surface border border-line" />
      ))}
    </div>
  );
}