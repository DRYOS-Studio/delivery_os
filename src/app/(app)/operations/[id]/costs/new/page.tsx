import { notFound } from "next/navigation";
import { CostForm } from "@/components/domain/CostForm";
import { PageHeader } from "@/components/layout/PageHeader";
import { requireAdmin } from "@/lib/auth/server";
import { getOperation } from "@/lib/db/queries/operations";
import { listReferralPartners } from "@/lib/db/queries/referral-partners";
import { loadPartnerCommissionRulesContext } from "@/lib/db/partner-commission-settings";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const profile = await requireAdmin(`/operations/${(await params).id}`);
  const { id } = await params;
  const supabase = await (
    await import("@/lib/db/client")
  ).createServer();
  const [op, partners, partnerCommissionRules] = await Promise.all([
    getOperation(id),
    listReferralPartners(),
    loadPartnerCommissionRulesContext(supabase),
  ]);
  if (!op) notFound();

  return (
    <>
      <PageHeader
        title="Novo custo"
        subtitle={`${op.client.name} · ${op.name}`}
      />
      <CostForm
        mode="create"
        operationId={id}
        isAdmin={profile.role === "admin"}
        operationMrr={op.monthlyRecurringRevenue}
        operationTaxRatePct={op.taxRatePct}
        partnerOptions={partners.map((p) => ({ id: p.id, name: p.name }))}
        partnerCommissionRules={partnerCommissionRules}
      />
    </>
  );
}
