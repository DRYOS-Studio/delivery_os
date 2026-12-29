import { notFound, redirect } from "next/navigation";
import { ClientCredentialForm } from "@/components/domain/ClientCredentialForm";
import { ClientVaultAccessGate } from "@/components/domain/ClientVaultAccessGate";
import { PageHeader } from "@/components/layout/PageHeader";
import { requireUser } from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";
import { listClientCredentials } from "@/lib/db/queries/client-credentials";
import { loadOperationVaultForm } from "@/lib/vault/load-operation-vault-form";
import { operationVaultPaths } from "@/lib/vault/vault-paths";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function OperationVaultEditPage({
  params,
}: {
  params: Promise<{ id: string; credentialId: string }>;
}): Promise<React.JSX.Element> {
  const { id, credentialId } = await params;
  if (!UUID_RE.test(id) || !UUID_RE.test(credentialId)) notFound();
  await requireUser(`/operations/${id}/cofre/${credentialId}/edit`);

  const loaded = await loadOperationVaultForm(id);
  if (loaded.kind === "not_found") redirect("/operations");
  if (loaded.kind === "blocked") {
    return (
      <ClientVaultAccessGate clientId={loaded.clientId} access={loaded.access} />
    );
  }

  const supabase = await createServer();
  const credentials = await listClientCredentials(
    loaded.clientId,
    { includeArchived: true },
    supabase,
  );
  const credential = credentials.find((c) => c.id === credentialId);
  if (!credential) notFound();

  const paths = operationVaultPaths(id);

  return (
    <>
      <PageHeader
        title="Editar credencial"
        subtitle={`${loaded.clientName} · ${loaded.operationName}`}
      />
      <ClientCredentialForm
        clientId={loaded.clientId}
        operations={loaded.operations}
        credential={credential}
        returnPath={paths.listHref}
        vaultContextOperationId={id}
      />
    </>
  );
}