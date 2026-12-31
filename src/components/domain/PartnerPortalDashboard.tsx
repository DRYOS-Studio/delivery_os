import { PartnerPortalDashboardClient } from "@/components/domain/PartnerPortalDashboardClient";
import type { PartnerPortalSnapshot } from "@/lib/db/queries/partner-portal";

type Props = {
  snapshot: PartnerPortalSnapshot;
  whatsappReferralUrl?: string | null;
  previewMode?: boolean;
  heading?: string;
  subheading?: string;
  loadError?: string | null;
};

export function PartnerPortalDashboard(props: Props): React.JSX.Element {
  return <PartnerPortalDashboardClient {...props} />;
}