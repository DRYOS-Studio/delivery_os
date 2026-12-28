import type { RealCashFlowSummary } from "@/lib/utils/real-cash-flow";
import { formatMoneyBR } from "@/lib/utils/money";
import { formatDateBR } from "@/lib/utils/date";

type Props = {
  summary: RealCashFlowSummary & { asOf: string };
  initialCashBalance: number | null;
  initialCashDate: string | null;
};

export function AdminRealCashFlowPanel({
  summary,
  initialCashBalance,
  initialCashDate,
}: Props): React.JSX.Element {
  return (
    <section
      className="bg-card border border-line rounded p-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
      data-testid="real-cash-flow-panel"
    >
      <div>
        <p className="text-xs text-mute uppercase tracking-wide">Caixa acumulado</p>
        <p className="font-display text-xl font-semibold text-ink">
          {formatMoneyBR(summary.balance)}
        </p>
        <p className="text-xs text-mute">
          até {formatDateBR(summary.asOf)}
          {initialCashDate && initialCashBalance !== null
            ? ` · base ${formatMoneyBR(initialCashBalance)} em ${formatDateBR(initialCashDate)}`
            : ""}
        </p>
      </div>
      <div>
        <p className="text-xs text-mute uppercase tracking-wide">Entradas liquidadas</p>
        <p className="font-display text-xl font-semibold text-ok">
          {formatMoneyBR(summary.cashIn)}
        </p>
      </div>
      <div>
        <p className="text-xs text-mute uppercase tracking-wide">Saídas pagas</p>
        <p className="font-display text-xl font-semibold text-ink">
          {formatMoneyBR(summary.cashOut)}
        </p>
      </div>
      <div>
        <p className="text-xs text-mute uppercase tracking-wide">Saídas previstas</p>
        <p className="font-display text-xl font-semibold text-warning">
          {formatMoneyBR(summary.projectedOut)}
        </p>
        <p className="text-xs text-mute">
          inclui contas a pagar previstas e DAS estimado quando não há guia real
        </p>
      </div>
      <div className="sm:col-span-2 lg:col-span-4 border-t border-line pt-3 mt-1">
        <p className="text-xs text-mute uppercase tracking-wide mb-2">
          Projeção 30 dias (após {formatDateBR(summary.asOf)})
        </p>
        <div className="grid gap-2 sm:grid-cols-3">
          <span className="text-sm text-ok">
            Entradas {formatMoneyBR(summary.projected30dIn)}
          </span>
          <span className="text-sm text-warning">
            Saídas {formatMoneyBR(summary.projected30dOut)}
          </span>
          <span className="text-sm text-ink font-medium">
            Saldo projetado {formatMoneyBR(summary.projected30dBalance)}
          </span>
        </div>
        {summary.upcomingEvents.length > 0 ? (
          <ul className="mt-2 text-xs text-mute space-y-1 max-h-32 overflow-y-auto">
            {summary.upcomingEvents.slice(0, 8).map((ev, i) => (
              <li key={`${ev.date}-${ev.kind}-${i}`}>
                {formatDateBR(ev.date)} ·{" "}
                {ev.direction === "in" ? "+" : "-"}
                {formatMoneyBR(ev.amount)} — {ev.label}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}