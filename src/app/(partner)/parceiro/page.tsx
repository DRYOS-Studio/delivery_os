import { PartnerPortalDashboard } from "@/components/domain/PartnerPortalDashboard";
import { getPartnerReferralWhatsAppUrl } from "@/lib/config/partner-referral-whatsapp";
import { fetchPartnerPortalSnapshot } from "@/lib/db/queries/partner-portal";
import { partnerPortalMonthsBack } from "@/lib/utils/partner-portal-months-back";

export default async function PartnerPortalPage() {
  const monthsBack = partnerPortalMonthsBack();
  const snapshot = await fetchPartnerPortalSnapshot(monthsBack);
  const whatsappReferralUrl = getPartnerReferralWhatsAppUrl();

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
      whatsappReferralUrl={whatsappReferralUrl}
    />
  );
}