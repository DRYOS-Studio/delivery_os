import { AdminPartnersSection } from "@/components/domain/AdminPartnersSection";
import { PageHeader } from "@/components/layout/PageHeader";
import { requireAdmin } from "@/lib/auth/server";
import { listReferralPartners } from "@/lib/db/queries/referral-partners";

export default async function AdminPartnersPage() {
  await requireAdmin();
  const partners = await listReferralPartners().catch(() => []);

  return (
    <>
      <PageHeader
        title="Parceiros indicadores"
        subtitle="Cadastro, indicações, convite ao portal e pagamentos."
      />
      <AdminPartnersSection partners={partners} />
    </>
  );
}