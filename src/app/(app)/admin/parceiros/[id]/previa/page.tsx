import Link from "next/link";
import { notFound } from "next/navigation";
import { PartnerPortalDashboard } from "@/components/domain/PartnerPortalDashboard";
import { requireAdmin } from "@/lib/auth/server";
import {
  fetchPartnerPortalSnapshotForAdmin,
  type PartnerPortalSnapshot,
} from "@/lib/db/queries/partner-portal";
import { getReferralPartner } from "@/lib/db/queries/referral-partners";

type Params = Promise<{ id: string }>;

const emptySnapshot: PartnerPortalSnapshot = {
  partner: null,
  totals: { due: 0, paid: 0, pending: 0 },
  nextPayment: { date: null, total: 0 },
  referrals: [],
};

export default async function AdminPartnerPreviewPage({
  params,
}: {
  params: Params;
}) {
  await requireAdmin();
  const { id } = await params;
  const partner = await getReferralPartner(id).catch(() => null);
  if (!partner) notFound();

  const snapshot =
    (await fetchPartnerPortalSnapshotForAdmin(id, 18).catch(() => null)) ??
  emptySnapshot;

  const displayName = snapshot.partner?.name ?? partner.name;

  return (
    <div className="min-h-[80vh] bg-bg">
      <div
        className="sticky top-0 z-20 border-b border-warning/40 bg-warning/15 px-4 py-2.5 text-center text-sm text-ink"
        role="status"
      >
        <span className="font-medium">Prévia:</span> você está vendo como{" "}
        <span className="font-display font-semibold">{displayName}</span>
        <span className="mx-2 text-mute">·</span>
        <Link
          href={`/admin/parceiros/${id}`}
          className="text-oak hover:underline"
        >
          Voltar à ficha
        </Link>
      </div>
      <div className="mx-auto max-w-lg px-4 py-6">
        <PartnerPortalDashboard snapshot={snapshot} />
      </div>
    </div>
  );
}