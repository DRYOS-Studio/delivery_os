import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminPartnerDetailControls } from "@/components/domain/AdminPartnerDetailControls";
import { PageHeader } from "@/components/layout/PageHeader";
import { requireAdmin } from "@/lib/auth/server";
import { listClients } from "@/lib/db/queries/clients";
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

  const [referrals, clients] = await Promise.all([
    listPartnerReferrals(id).catch(() => []),
    listClients().catch(() => []),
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
        profileLinked={Boolean(partner.profileId)}
        referrals={referrals}
        clients={clientPicks}
      />
    </>
  );
}