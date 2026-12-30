import { DashboardMRRSectionClient } from "@/components/domain/DashboardMRRSectionClient";
import type { ClientMRR } from "@/lib/db/queries/dashboard";

type Props = {
  mrrTotal: number;
  activeOperations: number;
  topClients: ClientMRR[];
};

export function DashboardMRRSection(props: Props): React.JSX.Element {
  return <DashboardMRRSectionClient {...props} />;
}