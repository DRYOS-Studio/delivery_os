import Link from "next/link";
import { notFound } from "next/navigation";
import { ClientIntakeSetupPanel } from "@/components/domain/ClientIntakeSetupPanel";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { requireAdmin } from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";
import { getClientIntakeContext } from "@/lib/db/queries/client-intake";
import { loadClientIntakeGateView } from "@/lib/db/queries/client-intake-gate";
import { listInternalPersons } from "@/lib/db/queries/persons";
import { listOperationsWithFrentes } from "@/lib/db/queries/operations";
import {
  listActiveIntakeTemplateOptions,
  resolveIntakeTemplateId,
} from "@/lib/client-intake/templates";
import { DEFAULT_ASSIGNEE_NAME } from "@/lib/client-intake/constants";

type Params = Promise<{ id: string }>;

export default async function ClientIntakeSetupPage({
  params,
}: {
  params: Params;
}): Promise<React.JSX.Element> {
  await requireAdmin("/clients");
  const { id } = await params;
  const ctx = await getClientIntakeContext(id);
  if (!ctx) notFound();

  const supabase = await createServer();
  const [templates, defaultTemplateId, operations, internalPersons, gateView] =
    await Promise.all([
      listActiveIntakeTemplateOptions(supabase),
      resolveIntakeTemplateId(supabase, "default"),
      listOperationsWithFrentes(),
      listInternalPersons(),
      loadClientIntakeGateView(supabase, id),
    ]);

  const rafaelMatches = internalPersons.filter(
    (p) => p.name.trim().toLowerCase() === DEFAULT_ASSIGNEE_NAME.toLowerCase(),
  );
  const defaultAssigneeId =
    rafaelMatches.length === 1 ? rafaelMatches[0]!.id : null;

  const operationPicks = operations
    .filter((o) => o.clientId === ctx.clientId || o.id === ctx.operationId)
    .map((o) => ({
      id: o.id,
      name: o.name,
      clientName: o.clientName,
      frentes: o.frentes,
    }));

  if (
    ctx.operationId &&
    !operationPicks.some((o) => o.id === ctx.operationId)
  ) {
    const op = operations.find((o) => o.id === ctx.operationId);
    if (op) {
      operationPicks.push({
        id: op.id,
        name: op.name,
        clientName: op.clientName,
        frentes: op.frentes,
      });
    }
  }

  return (
    <>
      <PageHeader
        title="Configurar entrada"
        subtitle={ctx.clientName}
        actions={
          <Link href="/clients/registration-invites">
            <Button variant="ghost">Voltar à entrada de clientes</Button>
          </Link>
        }
      />
      {ctx.intakeHoldReason && (
        <p className="text-sm text-warning mb-4 bg-warning-bg border border-warning rounded px-3 py-2">
          Aguardando cronograma: {ctx.intakeHoldReason}
        </p>
      )}
      <ClientIntakeSetupPanel
        clientId={ctx.clientId}
        clientName={ctx.clientName}
        onboardingD0={ctx.onboardingD0}
        operationId={ctx.operationId}
        frenteId={ctx.frenteId}
        catalogGroup={ctx.catalogGroup}
        templates={templates}
        defaultTemplateId={defaultTemplateId}
        operations={operationPicks}
        defaultAssigneeId={defaultAssigneeId}
        inContractGate={gateView.inGate}
        canCreateOperation={gateView.canCreateOperation}
        primaryContractId={gateView.primaryContractId}
        primaryContractStatus={gateView.contracts[0]?.status ?? null}
        contractStartDate={
          gateView.vigenteContract?.startDate ??
          gateView.contracts[0]?.startDate ??
          null
        }
        contractMonthlyValue={gateView.primaryContractFinancials?.monthlyValue ?? null}
        contractImplementationFee={
          gateView.primaryContractFinancials?.implementationFee ?? null
        }
        contractFirstBillingDate={
          gateView.primaryContractFinancials?.firstBillingDate ?? null
        }
      />
    </>
  );
}