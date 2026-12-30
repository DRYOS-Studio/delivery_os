import { DashboardFinanceSectionClient } from "@/components/domain/DashboardFinanceSectionClient";
import type { AdminReceivablesSummary } from "@/lib/db/queries/admin-finance-receivables";
import type { ClientChargeRow } from "@/lib/db/queries/client-charges";
import type { DreCompetenceSummary } from "@/lib/utils/dre-competence";
import type { RealCashFlowSummary } from "@/lib/utils/real-cash-flow";

export type DashboardFinanceOverdueItem = Pick<
  ClientChargeRow,
  "id" | "chargeType" | "dueDate" | "openAmount"
>;

type Props = {
  competenceYm: string;
  realCash: RealCashFlowSummary & { asOf: string };
  dre: DreCompetenceSummary;
  clientCash: AdminReceivablesSummary;
  overdueItems: DashboardFinanceOverdueItem[];
};

export function DashboardFinanceSection(props: Props): React.JSX.Element {
  return <DashboardFinanceSectionClient {...props} />;
}