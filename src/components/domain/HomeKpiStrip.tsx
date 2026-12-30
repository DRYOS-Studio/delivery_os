"use client";

import Link from "next/link";
import { FinancialGoalShortLabel } from "@/components/financial-privacy/FinancialGoalShortLabel";
import { FinancialValue } from "@/components/financial-privacy/FinancialValue";
import { MetricCard } from "@/components/ui/MetricCard";
import type { DashboardSummary } from "@/lib/db/queries/dashboard";

type HomeFinanceKpis = {
  cashBalance: number;
  dreNetProfit: number;
};

type Props = {
  summary: DashboardSummary;
  isAdmin: boolean;
  finance?: HomeFinanceKpis | null;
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

export function HomeKpiStrip({ summary, isAdmin, finance }: Props) {
  return (
    <div
      className={`grid grid-cols-2 md:grid-cols-3 gap-3 ${
        isAdmin ? "xl:grid-cols-6" : "xl:grid-cols-4"
      }`}
    >
      <MetricCard label="Operações ativas" value={summary.activeOperations} />
      <MetricCard label="Frentes saudáveis" value={summary.frentesHealthy} />
      <MetricCard
        label="Frentes paradas"
        value={summary.frentesStale}
        {...(summary.frentesStale > 0 ? { variant: "warning" as const } : {})}
      />
      <MetricCard label="Tasks abertas" value={summary.openTasks} />
      {isAdmin && finance && (
        <>
          <FinanceMetricLink
            href="/admin/financeiro"
            label="Caixa hoje"
            value={<FinancialValue kind="currency" value={finance.cashBalance} />}
          />
          <FinanceMetricLink
            href="/admin/financeiro"
            label="Lucro líquido do mês"
            value={
              <FinancialValue kind="currency" value={finance.dreNetProfit} />
            }
            hint={<FinancialGoalShortLabel value={25_000} />}
            {...(finance.dreNetProfit < 0
              ? { variant: "critical" as const }
              : {})}
          />
        </>
      )}
    </div>
  );
}