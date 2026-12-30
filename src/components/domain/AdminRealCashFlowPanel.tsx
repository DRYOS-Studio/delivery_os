import type { RealCashFlowSummary } from "@/lib/utils/real-cash-flow";
import type { FinancialFormatters } from "@/lib/financial-privacy/formatters";
import { formatDateBR } from "@/lib/utils/date";
import { AdminRealCashFlowProjection30d } from "@/components/domain/AdminRealCashFlowProjection30d";

type Props = {
  summary: RealCashFlowSummary & { asOf: string };
  initialCashBalance: number | null;
  initialCashDate: string | null;
  ff: FinancialFormatters;
};

export function AdminRealCashFlowPanel({
  summary,
  initialCashBalance,
  initialCashDate,
  ff,
}: Props): React.JSX.Element {
  return (
    <section
      className="bg-card border border-line rounded p-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
      data-testid="real-cash-flow-panel"
    >
      <div>
        <p className="text-xs text-mute uppercase tracking-wide">Caixa acumulado</p>
        <p className="font-display text-xl font-semibold text-ink">
          {ff.money(summary.balance)}
        </p>
        <p className="text-xs text-mute">
          até {formatDateBR(summary.asOf)}
          {initialCashDate && initialCashBalance !== null
            ? ` · base ${ff.money(initialCashBalance)} em ${formatDateBR(initialCashDate)}`
            : ""}
        </p>
      </div>
      <div>
        <p className="text-xs text-mute uppercase tracking-wide">Entradas liquidadas</p>
        <p className="font-display text-xl font-semibold text-ok">
          {ff.money(summary.cashIn)}
        </p>
      </div>
      <div>
        <p className="text-xs text-mute uppercase tracking-wide">Saídas pagas</p>
        <p className="font-display text-xl font-semibold text-ink">
          {ff.money(summary.cashOut)}
        </p>
      </div>
      <div>
        <p className="text-xs text-mute uppercase tracking-wide">Saídas previstas</p>
        <p className="font-display text-xl font-semibold text-warning">
          {ff.money(summary.projectedOut)}
        </p>
        <p className="text-xs text-mute">
          inclui contas a pagar previstas e DAS estimado quando não há guia real
        </p>
      </div>
      <AdminRealCashFlowProjection30d
        asOf={summary.asOf}
        startBalance={summary.balance}
        projected30dIn={summary.projected30dIn}
        projected30dOut={summary.projected30dOut}
        projected30dBalance={summary.projected30dBalance}
        upcomingEvents={summary.upcomingEvents}
      />
    </section>
  );
}