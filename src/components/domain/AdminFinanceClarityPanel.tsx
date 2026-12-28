import type { DreCompetenceSummary } from "@/lib/utils/dre-competence";
import type { RealCashFlowSummary } from "@/lib/utils/real-cash-flow";
import { formatDateBR } from "@/lib/utils/date";
import { formatMoneyBR } from "@/lib/utils/money";

type Props = {
  dre: DreCompetenceSummary;
  cashFlow?: RealCashFlowSummary & { asOf: string };
  /** Visão geral: só DRE e meta, sem repetir projeção +30d do caixa. */
  dreOnly?: boolean;
};

export function AdminFinanceClarityPanel({
  dre,
  cashFlow,
  dreOnly = false,
}: Props): React.JSX.Element {
  const goalPct = Math.min(100, Math.max(0, dre.goalPercent));

  return (
    <section
      className="bg-card border border-line rounded p-4 space-y-4"
      data-testid="finance-clarity-panel"
    >
      <div>
        <h2 className="font-display text-lg font-semibold text-ink">
          {dreOnly
            ? "DRE da competência e meta de lucro"
            : "DRE (competência) × fluxo de caixa real"}
        </h2>
        <p className="text-sm text-mute">
          {dreOnly
            ? `Competência ${dre.competenceYm}: receita, custos e lucro líquido do mês.`
            : `Competência ${dre.competenceYm}: receita e custos do mês. Caixa real liquidado até ${cashFlow ? formatDateBR(cashFlow.asOf) : "—"} com projeção +30 dias.`}
        </p>
      </div>

      <div
        className={`grid gap-3 sm:grid-cols-2 ${dreOnly ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}
      >
        <MetricCard
          label="Receita (competência)"
          value={formatMoneyBR(dre.revenue)}
        />
        <MetricCard label="Custos (competência)" value={formatMoneyBR(dre.costs)} />
        <MetricCard
          label="Lucro líquido (competência)"
          value={formatMoneyBR(dre.netProfit)}
          accent="ok"
        />
        {!dreOnly && cashFlow ? (
          <MetricCard
            label="Saldo caixa +30d"
            value={formatMoneyBR(cashFlow.projected30dBalance)}
            hint={`entradas ${formatMoneyBR(cashFlow.projected30dIn)} · saídas ${formatMoneyBR(cashFlow.projected30dOut)}`}
          />
        ) : null}
      </div>

      <div data-testid="profit-goal-thermometer" className="space-y-2">
        <div className="flex justify-between text-sm text-ink">
          <span>
            Meta de lucro líquido ({formatMoneyBR(dre.monthlyProfitGoal)}/mês)
          </span>
          <span>
            {dre.goalPercent.toFixed(1)}% · gap {formatMoneyBR(dre.goalGap)}
          </span>
        </div>
        <div className="h-2 rounded-full bg-cream-paper border border-line overflow-hidden">
          <div
            className="h-full bg-sage transition-all"
            style={{ width: `${goalPct}%` }}
          />
        </div>
      </div>
    </section>
  );
}

function MetricCard({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: string;
  hint?: string;
  accent?: "ok";
}): React.JSX.Element {
  return (
    <div className="rounded border border-line bg-cream-paper/40 p-3">
      <p className="text-xs text-mute uppercase tracking-wide">{label}</p>
      <p
        className={`font-display text-xl font-semibold ${
          accent === "ok" ? "text-ok" : "text-ink"
        }`}
      >
        {value}
      </p>
      {hint ? <p className="text-xs text-mute mt-1">{hint}</p> : null}
    </div>
  );
}