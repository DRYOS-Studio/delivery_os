import { notFound } from "next/navigation";
import { CostForm } from "@/components/domain/CostForm";
import { PageHeader } from "@/components/layout/PageHeader";
import { requireAdmin } from "@/lib/auth/server";
import { getOperationCost } from "@/lib/db/queries/operation-costs";
import { getOperation } from "@/lib/db/queries/operations";
import { listReferralPartners } from "@/lib/db/queries/referral-partners";
import { loadPartnerCommissionRulesContext } from "@/lib/db/partner-commission-settings";
import { createServer } from "@/lib/db/client";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string; cid: string }>;
}) {
  const { id, cid } = await params;
  const profile = await requireAdmin(`/operations/${id}`);
  const supabase = await createServer();
  const [op, cost, partners, partnerCommissionRules] = await Promise.all([
    getOperation(id),
    getOperationCost(cid),
    listReferralPartners(),
    loadPartnerCommissionRulesContext(supabase),
  ]);
  if (!op || !cost || cost.operationId !== id) notFound();

  return (
    <>
      <PageHeader
        title="Editar custo"
        subtitle={`${op.client.name} · ${op.name}`}
      />
      <CostForm
        mode="edit"
        operationId={id}
        initialData={cost}
        isAdmin={profile.role === "admin"}
        operationMrr={op.monthlyRecurringRevenue}
        operationTaxRatePct={op.taxRatePct}
        partnerOptions={partners.map((p) => ({ id: p.id, name: p.name }))}
        partnerCommissionRules={partnerCommissionRules}
      />
    </>
  );
}
