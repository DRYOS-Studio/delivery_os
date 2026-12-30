"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  createFinancialLiabilityAction,
  generateLiabilityPayableAction,
} from "@/lib/actions/financial-liabilities";
import type { FinancialLiabilityRow } from "@/lib/db/queries/financial-liabilities";
import { useFinancialValuesHidden } from "@/components/financial-privacy/FinancialPrivacyProvider";
import { formatMoneyBR } from "@/lib/utils/money";
import { Button } from "@/components/ui/Button";

type Props = {
  rows: FinancialLiabilityRow[];
  defaultCompetenceYm: string;
};

export function AdminFinancialLiabilitiesPanel({
  rows,
  defaultCompetenceYm,
}: Props): React.JSX.Element {
  const hidden = useFinancialValuesHidden();
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const totalDebt = rows
    .filter((r) => r.status === "ativo")
    .reduce((s, r) => s + r.remainingBalance, 0);

  async function onCreate(formData: FormData) {
    setError(null);
    setBusy(true);
    const res = await createFinancialLiabilityAction(formData);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    formRef.current?.reset();
    router.refresh();
  }

  async function onGenerate(liabilityId: string) {
    setError(null);
    setBusy(true);
    const res = await generateLiabilityPayableAction(
      liabilityId,
      defaultCompetenceYm,
    );
    setBusy(false);
    if (!res.ok) setError(res.error);
    else router.refresh();
  }

  return (
    <section
      className="bg-card border border-line rounded p-4 space-y-4"
      data-testid="financial-liabilities-panel"
    >
      <div>
        <h2 className="font-display text-lg font-semibold text-ink">
          Passivos e dívidas
        </h2>
        <p className="text-sm text-mute">
          Saldo devedor total (ativos):{" "}
          <span className="text-ink font-medium">
            {formatMoneyBR(totalDebt, { hidden })}
          </span>
        </p>
      </div>
      {error ? (
        <p className="text-sm text-critical" role="alert">
          {error}
        </p>
      ) : null}
      <form
        ref={formRef}
        action={onCreate}
        className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
      >
        <input
          name="name"
          placeholder="Nome"
          className="rounded border border-line px-3 py-2 text-sm"
          required
        />
        <input
          name="creditor"
          placeholder="Credor"
          className="rounded border border-line px-3 py-2 text-sm"
          required
        />
        <select name="kind" className="rounded border border-line px-3 py-2 text-sm">
          <option value="emprestimo">Empréstimo</option>
          <option value="parcelamento_imposto">Parcelamento imposto</option>
          <option value="cartao_parcelado">Cartão parcelado</option>
          <option value="fornecedor">Fornecedor</option>
          <option value="outro">Outro</option>
        </select>
        <input
          name="original_amount"
          placeholder="Valor original"
          className="rounded border border-line px-3 py-2 text-sm"
          required
        />
        <input
          name="remaining_balance"
          placeholder="Saldo devedor"
          className="rounded border border-line px-3 py-2 text-sm"
          required
        />
        <input
          name="installment_amount"
          placeholder="Valor parcela"
          className="rounded border border-line px-3 py-2 text-sm"
        />
        <input
          name="due_day"
          type="number"
          min={1}
          max={31}
          placeholder="Dia venc."
          className="rounded border border-line px-3 py-2 text-sm"
        />
        <Button type="submit" disabled={busy} className="sm:col-span-2 lg:col-span-3">
          Adicionar passivo
        </Button>
      </form>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-mute border-b border-line">
              <th className="p-2">Nome</th>
              <th className="p-2">Saldo</th>
              <th className="p-2">Status</th>
              <th className="p-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-line/60">
                <td className="p-2">{r.name}</td>
                <td className="p-2">{formatMoneyBR(r.remainingBalance, { hidden })}</td>
                <td className="p-2">{r.status}</td>
                <td className="p-2 text-right">
                  {r.status === "ativo" ? (
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => void onGenerate(r.id)}
                    >
                      Gerar parcela {defaultCompetenceYm}
                    </Button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}