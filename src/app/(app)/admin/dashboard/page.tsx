import { DashboardCashSection } from "@/components/domain/DashboardCashSection";
import { DashboardCountsGrid } from "@/components/domain/DashboardCountsGrid";
import { DashboardMRRSection } from "@/components/domain/DashboardMRRSection";
import { DashboardPersonsSection } from "@/components/domain/DashboardPersonsSection";
import { DashboardVillainsSection } from "@/components/domain/DashboardVillainsSection";
import { PageHeader } from "@/components/layout/PageHeader";
import { requireAdmin } from "@/lib/auth/server";
import { getGlobalClientCashSummary } from "@/lib/db/queries/client-charges";
import {
  getDashboardSummary,
  getTopClientsByMRR,
  getTopVillainsByFrequency,
} from "@/lib/db/queries/dashboard";

export default async function Page() {
  await requireAdmin();

  const [summary, topClients, topVillains, cashSummary] = await Promise.all([
    getDashboardSummary({ isAdmin: true }),
    getTopClientsByMRR(5),
    getTopVillainsByFrequency(5),
    getGlobalClientCashSummary(),
  ]);

  return (
    <>
      <PageHeader
        title="Painel"
        subtitle="Visão agregada: receita, saúde, capacidade e tração."
      />
      <div className="flex flex-col gap-8">
        <DashboardMRRSection
          mrrTotal={summary.mrrTotal}
          activeOperations={summary.activeOperations}
          topClients={topClients}
          monthlyCostsTotal={summary.monthlyCostsTotal}
          monthlyMarginTotal={summary.monthlyMarginTotal}
        />
        <DashboardCashSection summary={cashSummary} />
        <DashboardCountsGrid
          activeOperations={summary.activeOperations}
          archivedOperations={summary.archivedOperations}
          frentesHealthy={summary.frentesHealthy}
          frentesStale={summary.frentesStale}
          openTasks={summary.openTasks}
        />
        <DashboardVillainsSection
          topVillains={topVillains}
          quickWinsLast30d={summary.quickWinsLast30d}
        />
        <DashboardPersonsSection
          internalPersons={summary.internalPersons}
          externalPersons={summary.externalPersons}
          openAllocations={summary.openAllocations}
        />
      </div>
    </>
  );
}
