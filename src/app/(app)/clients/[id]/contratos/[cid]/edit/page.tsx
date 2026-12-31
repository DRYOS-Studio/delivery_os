import { notFound } from "next/navigation";
import { ClientContractSignaturePanel } from "@/components/domain/ClientContractSignaturePanel";
import { ClientContractForm } from "@/components/domain/ClientContractForm";
import { ClientContractRemoveSection } from "@/components/domain/ClientContractRemoveSection";
import { ContractPriceStepsSection } from "@/components/domain/ContractPriceStepsSection";
import { requireAdmin } from "@/lib/auth/server";
import { listContractPriceSteps } from "@/lib/db/queries/contract-price-steps";
import { listClientContractSigners } from "@/lib/db/queries/client-contract-signers";
import { getClientContract } from "@/lib/db/queries/client-contracts";
import { listClientOperationOptions } from "@/lib/db/queries/client-operation-options";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type SearchParams = Promise<{ returnTo?: string }>;

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; cid: string }>;
  searchParams: SearchParams;
}): Promise<React.JSX.Element> {
  const { id, cid } = await params;
  const { returnTo } = await searchParams;
  const safeReturnTo = returnTo?.startsWith("/clients/") ? returnTo : undefined;
  if (!UUID_RE.test(id) || !UUID_RE.test(cid)) notFound();
  await requireAdmin(`/clients/${id}/contratos/${cid}/edit`);
  const [contract, operationOptions, priceSteps, signers] = await Promise.all([
    getClientContract(cid),
    listClientOperationOptions(id),
    listContractPriceSteps(cid),
    listClientContractSigners(cid),
  ]);
  if (!contract || contract.clientId !== id) notFound();
  return (
    <>
      <ClientContractSignaturePanel
        clientId={id}
        contract={{
          ...contract,
          signatureStatus: contract.signatureStatus,
          signatureSentAt: contract.signatureSentAt,
          signatureCompletedAt: contract.signatureCompletedAt,
          signatureError: contract.signatureError,
          zapsignDocToken: contract.zapsignDocToken,
        }}
        signers={signers}
      />
      <ClientContractForm
        mode="edit"
        clientId={id}
        contract={contract}
        operationOptions={operationOptions}
        {...(safeReturnTo ? { returnTo: safeReturnTo } : {})}
      />
      <ContractPriceStepsSection contractId={cid} steps={priceSteps} />
      <ClientContractRemoveSection
        clientId={id}
        contractId={cid}
        contractLabel={contract.label}
        {...(safeReturnTo ? { returnTo: safeReturnTo } : {})}
      />
    </>
  );
}