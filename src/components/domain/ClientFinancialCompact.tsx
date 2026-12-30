import { FinancialValue } from "@/components/financial-privacy/FinancialValue";
import { Pill } from "@/components/ui/Pill";
import type { RecurringMarginListDisplay } from "@/lib/client-financial/recurring-margin-list-display";
import { RecurringMarginListIndicators } from "@/components/domain/RecurringMarginListIndicators";

export type ClientFinancialCompactProps = {
  mrrTotal: number;
  ltvReceived: number;
  internalMonthlyCost: number | null;
  recurringMargin: RecurringMarginListDisplay;
  contractMrrMismatch: boolean;
};

export function ClientFinancialCompact({
  mrrTotal,
  ltvReceived,
  internalMonthlyCost,
  recurringMargin,
  contractMrrMismatch,
}: ClientFinancialCompactProps): React.JSX.Element {
  return (
    <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-mute">
      <span>
        MRR <FinancialValue kind="currency" value={mrrTotal} />
      </span>
      <span aria-hidden>·</span>
      <span>
        Total recebido{" "}
        <FinancialValue kind="currency" value={ltvReceived} />
      </span>
      <span aria-hidden>·</span>
      {recurringMargin.kind === "internal" ? (
        <span>
          Custo interno{" "}
          <FinancialValue
            kind="currency"
            value={internalMonthlyCost ?? 0}
          />
        </span>
      ) : (
        <RecurringMarginListIndicators
          margin={recurringMargin}
          withMarginLabelPrefix
        />
      )}
      {contractMrrMismatch && (
        <span title="Contrato vigente ≠ soma MRR">
          <Pill variant="warning">Contrato ≠ MRR</Pill>
        </span>
      )}
    </div>
  );
}