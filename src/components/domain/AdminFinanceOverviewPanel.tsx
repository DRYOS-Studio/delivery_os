import { AdminFinanceOverviewPanelClient } from "@/components/domain/AdminFinanceOverviewPanelClient";
import type { AdminReceivablesSummary } from "@/lib/db/queries/admin-finance-receivables";
import type { FinancialSettingsRow } from "@/lib/db/queries/financial-settings";
import type { DreCompetenceSummary } from "@/lib/utils/dre-competence";
import type { RealCashFlowSummary } from "@/lib/utils/real-cash-flow";
import type { FinanceOverviewAlert } from "@/lib/utils/admin-finance-overview-alerts";

type Props = {
  competenceYm: string;
  dre: DreCompetenceSummary;
  cashFlow: RealCashFlowSummary & { asOf: string };
  receivablesSummary: AdminReceivablesSummary;
  settings: FinancialSettingsRow;
  alerts: FinanceOverviewAlert[];
};

export async function AdminFinanceOverviewPanel(
  props: Props,
): Promise<React.JSX.Element> {
  return <AdminFinanceOverviewPanelClient {...props} />;
}