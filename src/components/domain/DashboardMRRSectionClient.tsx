"use client";

import { FinancialValue } from "@/components/financial-privacy/FinancialValue";
import { HorizontalBarChart } from "@/components/ui/HorizontalBarChart";
import type { ClientMRR } from "@/lib/db/queries/dashboard";

type Props = {
  mrrTotal: number;
  activeOperations: number;
  topClients: ClientMRR[];
};

export function DashboardMRRSectionClient({
  mrrTotal,
  activeOperations,
  topClients,
}: Props): React.JSX.Element {
  const chartData = topClients.map((c) => ({ label: c.name, value: c.mrr }));
  const opsLabel =
    activeOperations === 1 ? "operação ativa" : "operações ativas";

  return (
    <section className="flex flex-col gap-4" data-testid="dashboard-mrr-section">
      <h2 className="font-display text-lg font-semibold text-ink">
        Carteira recorrente (MRR)
      </h2>
      <div className="flex flex-col gap-2 p-5 bg-surface border border-line rounded-sm min-w-0">
        <p className="font-mono text-[10px] uppercase tracking-wide text-mute">
          Top clientes por MRR · MRR contratado:{" "}
          <FinancialValue kind="currency" value={mrrTotal} /> · {activeOperations}{" "}
          {opsLabel}
        </p>
        <HorizontalBarChart
          data={chartData}
          format="currency"
          emptyLabel="Sem operações ativas"
        />
      </div>
    </section>
  );
}