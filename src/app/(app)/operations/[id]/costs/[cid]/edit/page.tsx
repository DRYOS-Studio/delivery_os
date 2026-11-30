import { notFound } from "next/navigation";
import { CostForm } from "@/components/domain/CostForm";
import { PageHeader } from "@/components/layout/PageHeader";
import { requireAdmin } from "@/lib/auth/server";
import { getOperationCost } from "@/lib/db/queries/operation-costs";
import { getOperation } from "@/lib/db/queries/operations";
import { listReferralPartners } from "@/lib/db/queries/referral-partners";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string; cid: string }>;
}) {
  const { id, cid } = await params;
  const profile = await requireAdmin(`/operations/${id}`);
  const [op, cost, partners] = await Promise.all([
    getOperation(id),
    getOperationCost(cid),
    listReferralPartners(),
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
      />
    </>
  );
}
