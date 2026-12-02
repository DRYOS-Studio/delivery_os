import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminPartnerDetailControls } from "@/components/domain/AdminPartnerDetailControls";
import { PartnerPortalDashboard } from "@/components/domain/PartnerPortalDashboard";
import { PageHeader } from "@/components/layout/PageHeader";
import { requireAdmin } from "@/lib/auth/server";
import { listClients } from "@/lib/db/queries/clients";
import { fetchPartnerPortalSnapshotForAdmin } from "@/lib/db/queries/partner-portal";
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

  const [referrals, clients, commissionView] = await Promise.all([
    listPartnerReferrals(id).catch(() => []),
    listClients().catch(() => []),
    fetchPartnerPortalSnapshotForAdmin(id, 18).catch(() => null),
  ]);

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
      {commissionView ? (
        <PartnerPortalDashboard
          snapshot={commissionView}
          heading="Comissões"
          subheading="Mesma visão do portal — despesas de comissão no recebimento do cliente são a fonte principal; ajustes manuais abaixo não duplicam linhas de recebimento."
        />
      ) : null}
    </>
  );
}