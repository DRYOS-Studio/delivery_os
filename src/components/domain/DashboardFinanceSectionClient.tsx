"use client";

import Link from "next/link";
import { FinancialValue } from "@/components/financial-privacy/FinancialValue";
import { MetricCard } from "@/components/ui/MetricCard";
import { adminFinanceMainTabHref } from "@/lib/utils/admin-finance-navigation";
import { formatDateBR } from "@/lib/utils/date";
import type { DashboardFinanceOverdueItem } from "@/components/domain/DashboardFinanceSection";
import type { AdminReceivablesSummary } from "@/lib/db/queries/admin-finance-receivables";
import type { DreCompetenceSummary } from "@/lib/utils/dre-competence";
import type { RealCashFlowSummary } from "@/lib/utils/real-cash-flow";

type Props = {
  competenceYm: string;
  realCash: RealCashFlowSummary & { asOf: string };
  dre: DreCompetenceSummary;
  clientCash: AdminReceivablesSummary;
  overdueItems: DashboardFinanceOverdueItem[];
};

function formatCompetenceYmBr(competenceYm: string): string {
  const [y, m] = competenceYm.split("-");
  return `${m}/${y}`;
}

export function DashboardFinanceSectionClient({
  competenceYm,
  realCash,
  dre,
  clientCash,
  overdueItems,
}: Props): React.JSX.Element {
  const marginPct =
    dre.revenue <= 0 ? null : (dre.netProfit / dre.revenue) * 100;

  return (
    <section className="flex flex-col gap-4" data-testid="dashboard-finance-section">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink">
            Financeiro
          </h2>
          <p className="text-sm text-mute">
            Competência {formatCompetenceYmBr(competenceYm)}
          </p>
        </div>
        <Link
          href="/admin/financeiro"
          className="text-sm font-medium text-oak hover:underline"
        >
          Abrir Financeiro
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard
          label="Saldo em caixa hoje"
          value={<FinancialValue kind="currency" value={realCash.balance} />}
          hint={`até ${formatDateBR(realCash.asOf)}`}
        />
        <MetricCard
          label="Caixa projetado (30d)"
          value={
            <FinancialValue kind="currency" value={realCash.projected30dBalance} />
          }
          hint="entradas − saídas previstas"
          {...(realCash.projected30dBalance < 0
            ? { variant: "critical" as const }
            : {})}
        />
        <MetricCard
          label="Lucro líquido (DRE)"
          value={<FinancialValue kind="currency" value={dre.netProfit} />}
          hint={
            <span>
              <FinancialValue kind="percent" value={marginPct} fractionDigits={1} />{" "}
              margem · meta{" "}
              <FinancialValue kind="currency" value={dre.monthlyProfitGoal} />
            </span>
          }
          {...(dre.netProfit < 0 ? { variant: "critical" as const } : {})}
        />
        <MetricCard
          label="Em atraso"
          value={<FinancialValue kind="currency" value={clientCash.overdueTotal} />}
          hint={
            <span>
              A receber no mês:{" "}
              <FinancialValue
                kind="currency"
                value={clientCash.toReceiveThisMonth}
              />
            </span>
          }
          {...(clientCash.overdueTotal > 0 ? { variant: "critical" as const } : {})}
        />
      </div>

      {overdueItems.length > 0 ? (
        <div className="rounded-sm border border-line bg-surface px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <p className="text-sm font-medium text-ink">Cobranças em atraso</p>
            <Link
              href={adminFinanceMainTabHref("receber")}
              className="text-sm font-medium text-oak hover:underline"
            >
              Ver recebíveis
            </Link>
          </div>
          <ul className="text-sm space-y-1">
            {overdueItems.map((c) => (
              <li key={c.id} className="flex justify-between gap-2">
                <span className="text-mute truncate">
                  {c.chargeType} · venc. {formatDateBR(c.dueDate)}
                </span>
                <span className="font-mono text-ink shrink-0">
                  <FinancialValue kind="currency" value={c.openAmount} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}