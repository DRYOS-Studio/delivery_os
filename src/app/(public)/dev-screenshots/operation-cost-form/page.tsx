import { notFound } from "next/navigation";
import { CostForm } from "@/components/domain/CostForm";
import { ACME_CORE_OPERATION_ID } from "@/lib/dev-fixtures/acme-core-operation-costs";
import { PARTNER_COMMISSION_CTX_LEGACY } from "@/lib/utils/partner-commission-test-context";

export default function DevScreenshotCostFormPage(): React.JSX.Element {
  if (process.env.NODE_ENV !== "development") notFound();

  return (
    <main className="min-h-screen bg-cream p-6 md:p-10 max-w-xl">
      <h1 className="font-display text-xl font-semibold text-ink mb-6">
        Novo custo
      </h1>
      <CostForm
        mode="create"
        operationId={ACME_CORE_OPERATION_ID}
        isAdmin
        operationMrr={3000}
        operationTaxRatePct={6}
        initialCategory="comissoes"
        partnerOptions={[{ id: "00000000-0000-4000-8000-000000000099", name: "Parceiro demo" }]}
        partnerCommissionRules={PARTNER_COMMISSION_CTX_LEGACY}
      />
    </main>
  );
}
