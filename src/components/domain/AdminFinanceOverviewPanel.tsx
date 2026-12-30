import Link from "next/link";
import type { AdminReceivablesSummary } from "@/lib/db/queries/admin-finance-receivables";
import type { FinancialSettingsRow } from "@/lib/db/queries/financial-settings";
import type { DreCompetenceSummary } from "@/lib/utils/dre-competence";
import type { RealCashFlowSummary } from "@/lib/utils/real-cash-flow";
import type { FinanceOverviewAlert } from "@/lib/utils/admin-finance-overview-alerts";
import { formatDateBR } from "@/lib/utils/date";
import { getFinancialFormatters } from "@/lib/financial-privacy/formatters";
import type { FinancialFormatters } from "@/lib/financial-privacy/formatters";
import { AdminFinanceCompetencePicker } from "@/components/domain/AdminFinanceCompetencePicker";
import { AdminFinanceClarityPanel } from "@/components/domain/AdminFinanceClarityPanel";
import { AdminRealCashFlowPanel } from "@/components/domain/AdminRealCashFlowPanel";

type Props = {
  competenceYm: string;
  dre: DreCompetenceSummary;
  cashFlow: RealCashFlowSummary & { asOf: string };
  receivablesSummary: AdminReceivablesSummary;
  settings: FinancialSettingsRow;
  alerts: FinanceOverviewAlert[];
};

function marginPct(
  dre: DreCompetenceSummary,
  ff: FinancialFormatters,
): string {
  if (dre.revenue <= 0) return "—";
  return ff.financialPercent((dre.netProfit / dre.revenue) * 100, 1);
}

function projectionHints(
  cashFlow: RealCashFlowSummary,
  ff: FinancialFormatters,
): string | undefined {
  const das = cashFlow.upcomingEvents.filter((e) => e.kind === "das");
  const comm = cashFlow.upcomingEvents.filter(
    (e) => e.kind === "commission" || e.kind === "disbursement",
  );
  const parts: string[] = [];
  if (das.length > 0) {
    parts.push(
      `DAS ${ff.money(das.reduce((s, e) => s + e.amount, 0))} na janela`,
    );
  }
  if (comm.length > 0) {
    parts.push(
      `Comissões ${ff.money(comm.reduce((s, e) => s + e.amount, 0))} na janela`,
    );
  }
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

export async function AdminFinanceOverviewPanel({
  competenceYm,
  dre,
  cashFlow,
  receivablesSummary,
  settings,
  alerts,
}: Props): Promise<React.JSX.Element> {
  const ff = await getFinancialFormatters();
  const margin = marginPct(dre, ff);
  const projHint = projectionHints(cashFlow, ff);

  return (
    <div className="space-y-6" data-testid="finance-overview">
      <AdminFinanceCompetencePicker competenceYm={competenceYm} />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Saldo em caixa hoje"
          value={ff.money(cashFlow.balance)}
          hint={
            settings.initialCashDate && settings.initialCashBalance !== null
              ? `Base ${ff.money(settings.initialCashBalance)} em ${formatDateBR(settings.initialCashDate)}`
              : "Configure o saldo inicial em Configurações"
          }
        />
        <KpiCard
          label="Caixa projetado em 30 dias"
          value={ff.money(cashFlow.projected30dBalance)}
          hint={projHint ?? "Projeção a partir do caixa de hoje"}
        />
        <KpiCard
          label="Lucro líquido do mês"
          value={ff.money(dre.netProfit)}
          hint={`Margem ${margin} · Gap meta ${ff.money(dre.goalGap)}`}
        />
        <KpiCard
          label="Recebíveis em atraso / a vencer no mês"
          value={ff.money(receivablesSummary.overdueTotal)}
          secondary={ff.money(receivablesSummary.toReceiveThisMonth)}
          secondaryLabel="A receber no mês"
          critical={receivablesSummary.overdueTotal > 0}
        />
      </div>

      {alerts.length > 0 ? (
        <ul className="space-y-2" data-testid="finance-overview-alerts">
          {alerts.map((a) => (
            <li key={a.kind}>
              <Link
                href={a.href}
                className="block text-sm rounded border border-warning/40 bg-warning/5 px-3 py-2 text-ink hover:border-warning"
              >
                {a.message}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      <AdminRealCashFlowPanel
        summary={cashFlow}
        initialCashBalance={settings.initialCashBalance}
        initialCashDate={settings.initialCashDate}
        ff={ff}
      />

      <AdminFinanceClarityPanel dre={dre} dreOnly ff={ff} />
    </div>
  );
}

function KpiCard({
  label,
  value,
  hint,
  secondary,
  secondaryLabel,
  critical,
}: {
  label: string;
  value: string;
  hint?: string;
  secondary?: string;
  secondaryLabel?: string;
  critical?: boolean;
}): React.JSX.Element {
  return (
    <div className="bg-card border border-line rounded p-4">
      <p className="font-mono text-[10px] uppercase text-mute">{label}</p>
      <p
        className={`font-display text-2xl font-semibold ${critical ? "text-critical" : "text-ink"}`}
      >
        {value}
      </p>
      {secondary !== undefined && secondaryLabel ? (
        <p className="text-xs text-mute mt-1">
          {secondaryLabel}: {secondary}
        </p>
      ) : null}
      {hint ? <p className="text-[10px] text-mute mt-1">{hint}</p> : null}
    </div>
  );
}