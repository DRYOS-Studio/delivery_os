import { notFound } from "next/navigation";
import { ClientContractForm } from "@/components/domain/ClientContractForm";
import { ClientContractRemoveSection } from "@/components/domain/ClientContractRemoveSection";
import { ContractPriceStepsSection } from "@/components/domain/ContractPriceStepsSection";
import { requireAdmin } from "@/lib/auth/server";
import { listContractPriceSteps } from "@/lib/db/queries/contract-price-steps";
import { getClientContract } from "@/lib/db/queries/client-contracts";
import { listClientOperationOptions } from "@/lib/db/queries/client-operation-options";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; cid: string }>;
  searchParams: Promise<{ returnTo?: string }>;
}): Promise<React.JSX.Element> {
  const { id, cid } = await params;
  const { returnTo: returnToRaw } = await searchParams;
  if (!UUID_RE.test(id) || !UUID_RE.test(cid)) notFound();
  await requireAdmin(`/clients/${id}/contratos/${cid}/edit`);
  const returnTo =
    returnToRaw?.trim().startsWith("/clients/") ? returnToRaw.trim() : undefined;
  const [contract, operationOptions, priceSteps] = await Promise.all([
    getClientContract(cid),
    listClientOperationOptions(id),
    listContractPriceSteps(cid),
  ]);
  if (!contract || contract.clientId !== id) notFound();
  return (
    <>
      <ClientContractForm
        mode="edit"
        clientId={id}
        contract={contract}
        operationOptions={operationOptions}
      />
      <ContractPriceStepsSection contractId={cid} steps={priceSteps} />
      <ClientContractRemoveSection
        clientId={id}
        contractId={cid}
        contractLabel={contract.label}
        {...(returnTo ? { returnTo } : {})}
      />
    </>
  );
}