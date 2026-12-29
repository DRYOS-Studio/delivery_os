import { Link2, Plus } from "lucide-react";
import Link from "next/link";
import { ClientIntakeAlerts } from "@/components/domain/ClientIntakeAlerts";
import { ClientIntakePipelineTable } from "@/components/domain/ClientIntakePipelineTable";
import { RegistrationInviteCreateForm } from "@/components/domain/RegistrationInviteCreateForm";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { DEFAULT_ASSIGNEE_NAME } from "@/lib/client-intake/constants";
import { buildClientIntakePipeline } from "@/lib/client-intake/pipeline";
import {
  listActiveIntakeTemplateOptions,
  listIntakeTemplateIdsForDetection,
  resolveIntakeTemplateId,
} from "@/lib/client-intake/templates";
import { requireAdmin } from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";
import { listRegistrationInvitations } from "@/lib/db/queries/client-registration-invitations";
import { listInternalPersons } from "@/lib/db/queries/persons";
import { listOperationsWithFrentes } from "@/lib/db/queries/operations";

type SearchParams = Promise<{ new?: string }>;

export default async function RegistrationInvitesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<React.JSX.Element> {
  await requireAdmin("/clients");
  const { new: showNew } = await searchParams;
  const supabase = await createServer();
  const [items, templates, defaultTemplateId, detectionTemplateIds, operations, internalPersons] =
    await Promise.all([
      listRegistrationInvitations(supabase),
      listActiveIntakeTemplateOptions(supabase),
      resolveIntakeTemplateId(supabase, "default"),
      listIntakeTemplateIdsForDetection(supabase),
      listOperationsWithFrentes(),
      listInternalPersons(),
    ]);

  const { rows, alerts } = await buildClientIntakePipeline(
    supabase,
    items,
    defaultTemplateId,
    detectionTemplateIds,
  );

  const rafaelMatches = internalPersons.filter(
    (p) => p.name.trim().toLowerCase() === DEFAULT_ASSIGNEE_NAME.toLowerCase(),
  );
  const defaultAssigneeId =
    rafaelMatches.length === 1 ? rafaelMatches[0]!.id : null;

  const templatePicks = templates.map((t) => ({ id: t.id, name: t.name }));
  const operationPicks = operations.map((o) => ({
    id: o.id,
    name: o.name,
    clientName: o.clientName,
    frentes: o.frentes,
  }));

  return (
    <>
      <PageHeader
        title="Entrada de clientes"
        subtitle="Convite, aprovação, contrato, operação e implantação em um só lugar"
        actions={
          showNew === "1" ? (
            <Link href="/clients/registration-invites">
              <Button variant="ghost">Ver fila</Button>
            </Link>
          ) : (
            <Link href="/clients/registration-invites?new=1">
              <Button variant="sage">
                <Plus className="w-4 h-4" strokeWidth={1.75} />
                Novo convite de cadastro
              </Button>
            </Link>
          )
        }
      />
      {showNew === "1" ? (
        <RegistrationInviteCreateForm />
      ) : (
        <>
          <ClientIntakeAlerts alerts={alerts} />
          <p className="text-sm text-mute mb-4 flex items-center gap-2">
            <Link2 className="w-4 h-4 text-oak" strokeWidth={1.75} />
            O cliente preenche pelo link do convite. O cadastro só vira cliente depois que
            você aprovar.
          </p>
          <ClientIntakePipelineTable
            rows={rows}
            templates={templatePicks}
            operations={operationPicks}
            defaultAssigneeId={defaultAssigneeId}
          />
        </>
      )}
    </>
  );
}