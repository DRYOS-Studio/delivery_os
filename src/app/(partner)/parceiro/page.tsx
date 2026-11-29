import { PartnerPortalDashboard } from "@/components/domain/PartnerPortalDashboard";
import { fetchPartnerPortalSnapshot } from "@/lib/db/queries/partner-portal";

export default async function PartnerPortalPage() {
  const snapshot = await fetchPartnerPortalSnapshot(18);

  return (
    <PartnerPortalDashboard
      snapshot={
        snapshot ?? {
          partner: null,
          totals: { due: 0, paid: 0, pending: 0 },
          nextPayment: { date: null, total: 0 },
          referrals: [],
        }
      }
    />
  );
}