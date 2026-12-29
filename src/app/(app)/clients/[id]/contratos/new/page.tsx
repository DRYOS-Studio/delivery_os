import { notFound } from "next/navigation";
import { ClientContractForm } from "@/components/domain/ClientContractForm";
import { requireAdmin } from "@/lib/auth/server";
import { listClientOperationOptions } from "@/lib/db/queries/client-operation-options";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type SearchParams = Promise<{ returnTo?: string }>;

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SearchParams;
}): Promise<React.JSX.Element> {
  const { id } = await params;
  const { returnTo } = await searchParams;
  if (!UUID_RE.test(id)) notFound();
  await requireAdmin(`/clients/${id}/contratos/new`);
  const operationOptions = await listClientOperationOptions(id);
  const safeReturnTo = returnTo?.startsWith("/clients/") ? returnTo : undefined;
  return (
    <ClientContractForm
      mode="create"
      clientId={id}
      operationOptions={operationOptions}
      {...(safeReturnTo ? { returnTo: safeReturnTo } : {})}
    />
  );
}
