"use client";

import { FinancialValue } from "@/components/financial-privacy/FinancialValue";
import { AdminRealCashFlowProjection30d } from "@/components/domain/AdminRealCashFlowProjection30d";
import type { RealCashFlowSummary } from "@/lib/utils/real-cash-flow";
import { formatDateBR, formatDateShortBR } from "@/lib/utils/date";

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
          <FinancialValue kind="currency" value={summary.balance} />
        </p>
        <p className="text-xs text-mute">
          até {formatDateBR(summary.asOf)}
          {initialCashDate && initialCashBalance !== null ? (
            <>
              {" "}
              · base{" "}
              <FinancialValue kind="currency" value={initialCashBalance} /> em{" "}
              {formatDateBR(initialCashDate)}
            </>
          ) : null}
        </p>
      </div>
      <div>
        <p className="text-xs text-mute uppercase tracking-wide">Entradas liquidadas</p>
        <p className="font-display text-xl font-semibold text-ok">
          <FinancialValue kind="currency" value={summary.cashIn} />
        </p>
      </div>
      <div>
        <p className="text-xs text-mute uppercase tracking-wide">Saídas pagas</p>
        <p className="font-display text-xl font-semibold text-ink">
          <FinancialValue kind="currency" value={summary.cashOut} />
        </p>
      </div>
      <div>
        <p className="text-xs text-mute uppercase tracking-wide">Saídas previstas</p>
        <p className="font-display text-xl font-semibold text-warning">
          <FinancialValue kind="currency" value={summary.projectedOut} />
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
        {...(summary.competenceMonthProjection
          ? {
              projectionEndLabel: formatDateShortBR(
                summary.competenceMonthProjection.windowEnd,
              ),
              monthStartBalance:
                summary.competenceMonthProjection.startBalance,
            }
          : {})}
      />
    </section>
  );
}