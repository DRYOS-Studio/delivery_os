import { PartnerPortalDashboardClient } from "@/components/domain/PartnerPortalDashboardClient";
import type { PartnerPortalSnapshot } from "@/lib/db/queries/partner-portal";

type Props = {
  snapshot: PartnerPortalSnapshot;
  heading?: string;
  subheading?: string;
};

export function PartnerPortalDashboard(props: Props): React.JSX.Element {
  return <PartnerPortalDashboardClient {...props} />;
}