"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  cancelClientContractSignatureAction,
  fetchSignedContractFileAction,
  resendClientContractForSignatureAction,
  sendClientContractForSignatureAction,
  verifyClientContractSignatureAction,
} from "@/lib/actions/client-contract-zapsign";
import type { ClientContractSignerRow } from "@/lib/db/queries/client-contract-signers";
import type { ClientContractRow } from "@/lib/db/queries/client-contracts";
import { formatDateBR } from "@/lib/utils/date";

type Props = {
  clientId: string;
  contract: ClientContractRow & {
    signatureStatus: string | null;
    signatureSentAt: string | null;
    signatureCompletedAt: string | null;
    signatureError: string | null;
    zapsignDocToken: string | null;
  };
  signers: ClientContractSignerRow[];
};

const SIGNER_STATUS_LABEL: Record<string, string> = {
  new: "Não abriu",
  "link-opened": "Abriu o link",
  signed: "Assinou",
};

export function ClientContractSignaturePanel({
  clientId,
  contract,
  signers,
}: Props): React.JSX.Element {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const sig = contract.signatureStatus;
  const canSend =
    contract.status === "rascunho" &&
    Boolean(contract.storagePath) &&
    Boolean(contract.startDate) &&
    !busy &&
    sig !== "sending" &&
    sig !== "pending" &&
    sig !== "partially_signed";

  async function run(
    fn: () => Promise<{ ok: boolean; error?: string }>,
  ): Promise<void> {
    setBusy(true);
    setError(null);
    const res = await fn();
    setBusy(false);
    if (!res.ok) setError(res.error ?? "Falha.");
    else router.refresh();
  }

  async function copyLink(url: string, id: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(id);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setError("Não foi possível copiar o link.");
    }
  }

  return (
    <section
      className="mb-6 p-4 border border-line rounded bg-card space-y-3"
      data-testid="client-contract-signature-panel"
    >
      <h3 className="font-display text-base text-ink font-semibold">Assinatura ZapSign</h3>
      {error && <p className="text-sm text-critical">{error}</p>}
      {contract.signatureError && (
        <p className="text-sm text-warning">{contract.signatureError}</p>
      )}
      {contract.signatureSentAt && (
        <p className="text-xs text-mute">
          Enviado em {formatDateBR(contract.signatureSentAt.slice(0, 10))}
        </p>
      )}
      {contract.signatureCompletedAt && (
        <p className="text-xs text-mute">
          Concluído em {formatDateBR(contract.signatureCompletedAt.slice(0, 10))}
        </p>
      )}

      {canSend && (
        <Button
          type="button"
          variant="sage"
          disabled={busy}
          onClick={() =>
            void run(() => sendClientContractForSignatureAction(contract.id, clientId))
          }
        >
          Enviar para assinatura
        </Button>
      )}

      {sig === "sending" && <p className="text-sm text-mute">Enviando…</p>}

      {(contract.status === "aguardando_assinatura" || sig === "partially_signed") && (
        <div className="space-y-3">
          {signers.map((s) => (
            <div key={s.id} className="text-sm border-t border-line pt-2">
              <p className="font-medium text-ink">
                {s.role === "client" ? "Cliente" : "Dryos"} — {s.name}
              </p>
              <p className="text-xs text-mute">
                {SIGNER_STATUS_LABEL[s.status] ?? s.status}
              </p>
              <div className="flex flex-wrap gap-2 mt-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => void copyLink(s.signUrl, s.id)}
                >
                  {copied === s.id ? "Copiado" : "Copiar link"}
                </Button>
              </div>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={busy}
              onClick={() =>
                void run(() =>
                  verifyClientContractSignatureAction(contract.id, clientId),
                )
              }
            >
              Verificar status
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() =>
                void run(() =>
                  cancelClientContractSignatureAction(contract.id, clientId),
                )
              }
            >
              Cancelar assinatura
            </Button>
          </div>
        </div>
      )}

      {sig === "signed_pending_file" && (
        <Button
          type="button"
          variant="primary"
          disabled={busy}
          onClick={() =>
            void run(() => fetchSignedContractFileAction(contract.id, clientId))
          }
        >
          Buscar arquivo assinado
        </Button>
      )}

      {["refused", "cancelled", "deleted", "expired", "error"].includes(sig ?? "") &&
        contract.status === "rascunho" && (
          <Button
            type="button"
            variant="sage"
            disabled={busy}
            onClick={() =>
              void run(() =>
                resendClientContractForSignatureAction(contract.id, clientId),
              )
            }
          >
            Reenviar para assinatura
          </Button>
        )}
    </section>
  );
}