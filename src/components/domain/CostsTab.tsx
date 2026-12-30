import { CostsTabClient } from "@/components/domain/CostsTabClient";
import type { OperationMonthlyCostsSnapshot } from "@/lib/db/queries/operation-costs";

type Props = {
  operationId: string;
  snapshot: OperationMonthlyCostsSnapshot;
  monthlyRecurringRevenue: number | null;
};

export function CostsTab(props: Props): React.JSX.Element {
  return <CostsTabClient {...props} />;
}