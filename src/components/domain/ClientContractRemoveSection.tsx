"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteClientContractAction } from "@/lib/actions/client-contracts";
import { Button } from "@/components/ui/Button";

type Props = {
  clientId: string;
  contractId: string;
  contractLabel: string;
  returnTo?: string;
};

export function ClientContractRemoveSection({
  clientId,
  contractId,
  contractLabel,
  returnTo,
}: Props): React.JSX.Element {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onDelete() {
    if (
      !globalThis.confirm(
        "Remover este contrato e o arquivo? Cobranças vinculadas podem ser afetadas.",
      )
    ) {
      return;
    }
    setError(null);
    setBusy(true);
    const res = await deleteClientContractAction(contractId, clientId);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    const fallback = `/clients/${clientId}/contratos`;
    const target =
      returnTo?.startsWith("/clients/") && returnTo.trim() !== ""
        ? returnTo
        : fallback;
    router.push(target);
    router.refresh();
  }

  return (
    <section
      className="mt-10 pt-8 border-t border-line"
      data-testid="client-contract-remove-section"
    >
      <h2 className="font-display text-base text-ink font-semibold mb-2">
        Zona de risco
      </h2>
      <p className="text-sm text-mute mb-4">
        Remove o contrato &quot;{contractLabel}&quot; e o arquivo anexo. Esta ação não pode
        ser desfeita.
      </p>
      {error && (
        <p className="text-sm text-critical mb-3" role="alert">
          {error}
        </p>
      )}
      <Button
        type="button"
        variant="ghost"
        className="text-critical min-h-[44px]"
        disabled={busy}
        onClick={() => void onDelete()}
      >
        {busy ? "Removendo…" : "Remover contrato"}
      </Button>
    </section>
  );
}