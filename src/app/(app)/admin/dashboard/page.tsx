import { DashboardCountsGrid } from "@/components/domain/DashboardCountsGrid";
import { DashboardFinanceSection } from "@/components/domain/DashboardFinanceSection";
import { DashboardMRRSection } from "@/components/domain/DashboardMRRSection";
import { DashboardPersonsSection } from "@/components/domain/DashboardPersonsSection";
import { DashboardVillainsSection } from "@/components/domain/DashboardVillainsSection";
import { PageHeader } from "@/components/layout/PageHeader";
import { requireAdmin } from "@/lib/auth/server";
import { listAdminReceivables } from "@/lib/db/queries/admin-finance-receivables";
import {
  getDashboardSummary,
  getTopClientsByMRR,
  getTopVillainsByFrequency,
} from "@/lib/db/queries/dashboard";
import { loadDreCompetenceSummary } from "@/lib/db/queries/dre-competence-summary";
import { loadRealCashFlowSummary } from "@/lib/db/queries/real-cash-flow-summary";
import { calendarDateLocalToday } from "@/lib/utils/calendar-date";

function selectOverdueItems(
  rows: Awaited<ReturnType<typeof listAdminReceivables>>["rows"],
) {
  return rows
    .filter((c) => c.effectiveStatus === "atrasada" && c.openAmount > 0)
    .slice(0, 5)
    .map((c) => ({
      id: c.id,
      chargeType: c.chargeType,
      dueDate: c.dueDate,
      openAmount: c.openAmount,
    }));
}

export default async function Page() {
  await requireAdmin();

  const asOf = calendarDateLocalToday();
  const competenceYm = asOf.slice(0, 7);

  const [
    summary,
    topClients,
    topVillains,
    realCash,
    dre,
    receivables,
  ] = await Promise.all([
    getDashboardSummary({ isAdmin: true }),
    getTopClientsByMRR(5),
    getTopVillainsByFrequency(5),
    loadRealCashFlowSummary(asOf),
    loadDreCompetenceSummary(competenceYm),
    listAdminReceivables(undefined, asOf),
  ]);

  const overdueItems = selectOverdueItems(receivables.rows);

  return (
    <>
      <PageHeader
        title="Painel"
        subtitle="Visão agregada: receita, saúde, capacidade e tração."
      />
      <div className="flex flex-col gap-8">
        <DashboardFinanceSection
          competenceYm={competenceYm}
          realCash={realCash}
          dre={dre}
          clientCash={receivables.summary}
          overdueItems={overdueItems}
        />
        <DashboardMRRSection
          mrrTotal={summary.mrrTotal}
          activeOperations={summary.activeOperations}
          topClients={topClients}
        />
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