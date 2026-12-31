import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminPartnerDetailControls } from "@/components/domain/AdminPartnerDetailControls";
import { PartnerPortalDashboard } from "@/components/domain/PartnerPortalDashboard";
import { PageHeader } from "@/components/layout/PageHeader";
import { requireAdmin } from "@/lib/auth/server";
import { listClients } from "@/lib/db/queries/clients";
import { fetchPartnerPortalSnapshotForAdmin } from "@/lib/db/queries/partner-portal";
import { getPartnerReferralWhatsAppUrl } from "@/lib/config/partner-referral-whatsapp";
import { partnerPortalMonthsBack } from "@/lib/utils/partner-portal-months-back";
import {
  getReferralPartner,
  listPartnerReferrals,
} from "@/lib/db/queries/referral-partners";

type Params = Promise<{ id: string }>;

export default async function AdminPartnerDetailPage({
  params,
}: {
  params: Params;
}) {
  await requireAdmin();
  const { id } = await params;
  const partner = await getReferralPartner(id).catch(() => null);
  if (!partner) notFound();

  const monthsBack = partnerPortalMonthsBack();
  const [referrals, clients, commissionResult] = await Promise.all([
    listPartnerReferrals(id).catch(() => []),
    listClients().catch(() => []),
    fetchPartnerPortalSnapshotForAdmin(id, monthsBack)
      .then((data) => ({ data, error: null as string | null }))
      .catch((e: unknown) => ({
        data: null,
        error:
          e instanceof Error ? e.message : "Erro ao consultar comissões.",
      })),
  ]);
  const whatsappReferralUrl = getPartnerReferralWhatsAppUrl();

  const clientPicks = clients.map((c) => ({ id: c.id, name: c.name }));

  return (
    <>
      <p className="mb-2">
        <Link href="/admin/parceiros" className="text-sm text-oak hover:underline">
          ← Parceiros
        </Link>
      </p>
      <PageHeader title={partner.name} subtitle="Indicações, login e pagamentos." />
      <AdminPartnerDetailControls
        partnerId={partner.id}
        partnerName={partner.name}
        partnerEmail={partner.email}
        partnerNotes={partner.notes}
        commissionPaymentDay={partner.commissionPaymentDay}
        profileLinked={Boolean(partner.profileId)}
        referrals={referrals}
        clients={clientPicks}
      />
      <PartnerPortalDashboard
        snapshot={
          commissionResult.data ?? {
            partner: null,
            totals: { due: 0, paid: 0, pending: 0 },
            nextPayment: { date: null, total: 0 },
            referrals: [],
          }
        }
        whatsappReferralUrl={whatsappReferralUrl}
        previewMode
        heading="Comissões"
        subheading="Mesma visão do portal do parceiro."
        loadError={commissionResult.error}
      />
    </>
  );
}