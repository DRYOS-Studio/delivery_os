import Link from "next/link";
import { MetricCard } from "@/components/ui/MetricCard";
import type { AdminReceivablesSummary } from "@/lib/db/queries/admin-finance-receivables";
import type { ClientChargeRow } from "@/lib/db/queries/client-charges";
import { adminFinanceMainTabHref } from "@/lib/utils/admin-finance-navigation";
import type { DreCompetenceSummary } from "@/lib/utils/dre-competence";
import { getFinancialFormatters } from "@/lib/financial-privacy/formatters";
import { formatDateBR } from "@/lib/utils/date";
import type { RealCashFlowSummary } from "@/lib/utils/real-cash-flow";

export type DashboardFinanceOverdueItem = Pick<
  ClientChargeRow,
  "id" | "chargeType" | "dueDate" | "openAmount"
>;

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

export async function DashboardFinanceSection({
  competenceYm,
  realCash,
  dre,
  clientCash,
  overdueItems,
}: Props): Promise<React.JSX.Element> {
  const ff = await getFinancialFormatters();
  const margin =
    dre.revenue <= 0
      ? "—"
      : ff.financialPercent((dre.netProfit / dre.revenue) * 100, 1);
  const metaHint = `meta ${ff.money(dre.monthlyProfitGoal)}`;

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
          value={ff.money(realCash.balance)}
          hint={`até ${formatDateBR(realCash.asOf)}`}
        />
        <MetricCard
          label="Caixa projetado (30d)"
          value={ff.money(realCash.projected30dBalance)}
          hint="entradas − saídas previstas"
          {...(realCash.projected30dBalance < 0
            ? { variant: "critical" as const }
            : {})}
        />
        <MetricCard
          label="Lucro líquido (DRE)"
          value={ff.money(dre.netProfit)}
          hint={`${margin} margem · ${metaHint}`}
          {...(dre.netProfit < 0 ? { variant: "critical" as const } : {})}
        />
        <MetricCard
          label="Em atraso"
          value={ff.money(clientCash.overdueTotal)}
          hint={`A receber no mês: ${ff.money(clientCash.toReceiveThisMonth)}`}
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
                  {ff.money(c.openAmount)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}