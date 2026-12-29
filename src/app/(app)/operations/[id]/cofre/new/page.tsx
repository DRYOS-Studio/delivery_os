import { notFound, redirect } from "next/navigation";
import { ClientCredentialForm } from "@/components/domain/ClientCredentialForm";
import { ClientVaultAccessGate } from "@/components/domain/ClientVaultAccessGate";
import { PageHeader } from "@/components/layout/PageHeader";
import { requireUser } from "@/lib/auth/server";
import { loadOperationVaultForm } from "@/lib/vault/load-operation-vault-form";
import { operationVaultPaths } from "@/lib/vault/vault-paths";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function OperationVaultNewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.JSX.Element> {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  await requireUser(`/operations/${id}/cofre/new`);

  const loaded = await loadOperationVaultForm(id);
  if (loaded.kind === "not_found") redirect("/operations");
  if (loaded.kind === "blocked") {
    return (
      <ClientVaultAccessGate clientId={loaded.clientId} access={loaded.access} />
    );
  }

  const paths = operationVaultPaths(id);

  return (
    <>
      <PageHeader
        title="Nova credencial"
        subtitle={`${loaded.clientName} · ${loaded.operationName}`}
      />
      {loaded.accessWarning ? (
        <p className="text-sm text-mute mb-4 border border-line rounded px-3 py-2 bg-card">
          Aviso: {loaded.accessWarning}
        </p>
      ) : null}
      <ClientCredentialForm
        clientId={loaded.clientId}
        operations={loaded.operations}
        defaultOperationId={id}
        returnPath={paths.listHref}
        vaultContextOperationId={id}
      />
    </>
  );
}