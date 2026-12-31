"use client";

import Link from "next/link";
import { FinancialValue } from "@/components/financial-privacy/FinancialValue";
import { AdminFinanceClarityPanel } from "@/components/domain/AdminFinanceClarityPanel";
import { AdminFinanceCompetencePicker } from "@/components/domain/AdminFinanceCompetencePicker";
import { AdminRealCashFlowPanel } from "@/components/domain/AdminRealCashFlowPanel";
import type { AdminReceivablesSummary } from "@/lib/db/queries/admin-finance-receivables";
import type { FinancialSettingsRow } from "@/lib/db/queries/financial-settings";
import type { FinanceOverviewAlert } from "@/lib/utils/admin-finance-overview-alerts";
import type { DreCompetenceSummary } from "@/lib/utils/dre-competence";
import type { RealCashFlowSummary } from "@/lib/utils/real-cash-flow";
import { formatDateBR, formatDateShortBR } from "@/lib/utils/date";

type Props = {
  competenceYm: string;
  dre: DreCompetenceSummary;
  cashFlow: RealCashFlowSummary & { asOf: string };
  receivablesSummary: AdminReceivablesSummary;
  settings: FinancialSettingsRow;
  alerts: FinanceOverviewAlert[];
};

function ProjectionHint({
  cashFlow,
}: {
  cashFlow: RealCashFlowSummary;
}): React.JSX.Element | string {
  const comp = cashFlow.competenceMonthProjection;
  const das = cashFlow.upcomingEvents.filter((e) => e.kind === "das");
  const comm = cashFlow.upcomingEvents.filter(
    (e) => e.kind === "commission" || e.kind === "disbursement",
  );
  const extra: React.ReactNode[] = [];
  if (das.length > 0) {
    const total = das.reduce((s, e) => s + e.amount, 0);
    extra.push(
      <span key="das">
        DAS <FinancialValue kind="currency" value={total} /> no mês
      </span>,
    );
  }
  if (comm.length > 0) {
    const total = comm.reduce((s, e) => s + e.amount, 0);
    extra.push(
      <span key="comm">
        Comissões <FinancialValue kind="currency" value={total} /> no mês
      </span>,
    );
  }

  if (comp) {
    return (
      <>
        <span>
          Saldo inicial{" "}
          <FinancialValue kind="currency" value={comp.startBalance} /> ·
          entradas{" "}
          <FinancialValue kind="currency" value={cashFlow.projected30dIn} /> ·
          saídas{" "}
          <FinancialValue kind="currency" value={cashFlow.projected30dOut} /> ·
          saldo final{" "}
          <FinancialValue kind="currency" value={cashFlow.projected30dBalance} />
        </span>
        {extra.length > 0 ? (
          <span>
            {extra.map((p, i) => (
              <span key={i}>
                {i > 0 ? " · " : " · "}
                {p}
              </span>
            ))}
          </span>
        ) : null}
      </>
    );
  }

  if (extra.length === 0) return "Projeção a partir do caixa de hoje";
  return (
    <>
      {extra.map((p, i) => (
        <span key={i}>
          {i > 0 ? " · " : null}
          {p}
        </span>
      ))}
    </>
  );
}

export function AdminFinanceOverviewPanelClient({
  competenceYm,
  dre,
  cashFlow,
  receivablesSummary,
  settings,
  alerts,
}: Props): React.JSX.Element {
  const marginPct =
    dre.revenue <= 0 ? null : (dre.netProfit / dre.revenue) * 100;

  return (
    <div className="space-y-6" data-testid="finance-overview">
      <AdminFinanceCompetencePicker competenceYm={competenceYm} />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Saldo em caixa hoje"
          value={<FinancialValue kind="currency" value={cashFlow.balance} />}
          hint={
            settings.initialCashDate && settings.initialCashBalance !== null ? (
              <span>
                Base{" "}
                <FinancialValue
                  kind="currency"
                  value={settings.initialCashBalance}
                />{" "}
                em {formatDateBR(settings.initialCashDate)}
              </span>
            ) : (
              "Configure o saldo inicial em Configurações"
            )
          }
        />
        <KpiCard
          label={
            cashFlow.competenceMonthProjection
              ? `Caixa projetado em ${formatDateShortBR(cashFlow.competenceMonthProjection.windowEnd)}`
              : "Caixa projetado em 30 dias"
          }
          value={
            <FinancialValue kind="currency" value={cashFlow.projected30dBalance} />
          }
          hint={<ProjectionHint cashFlow={cashFlow} />}
        />
        <KpiCard
          label="Lucro líquido do mês"
          value={<FinancialValue kind="currency" value={dre.netProfit} />}
          hint={
            <span>
              Margem{" "}
              <FinancialValue
                kind="percent"
                value={marginPct}
                fractionDigits={1}
              />{" "}
              · Gap meta{" "}
              <FinancialValue kind="currency" value={dre.goalGap} />
            </span>
          }
        />
        <KpiCard
          label="Recebíveis em atraso / a vencer no mês"
          value={
            <FinancialValue
              kind="currency"
              value={receivablesSummary.overdueTotal}
            />
          }
          secondary={
            <FinancialValue
              kind="currency"
              value={receivablesSummary.toReceiveThisMonth}
            />
          }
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
      />

      <AdminFinanceClarityPanel dre={dre} dreOnly />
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
  value: React.ReactNode;
  hint?: React.ReactNode;
  secondary?: React.ReactNode;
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