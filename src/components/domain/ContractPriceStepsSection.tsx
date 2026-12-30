"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { upsertContractPriceStepAction } from "@/lib/actions/contract-price-steps";
import type { ContractPriceStepRow } from "@/lib/db/queries/contract-price-steps";
import { useFinancialValuesHidden } from "@/components/financial-privacy/FinancialPrivacyProvider";
import { formatMoneyBR } from "@/lib/utils/money";
import { formatDateBR } from "@/lib/utils/date";
import { Button } from "@/components/ui/Button";

type Props = {
  contractId: string;
  steps: ContractPriceStepRow[];
};

export function ContractPriceStepsSection({
  contractId,
  steps,
}: Props): React.JSX.Element {
  const hidden = useFinancialValuesHidden();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(formData: FormData) {
    setError(null);
    setBusy(true);
    const res = await upsertContractPriceStepAction(contractId, formData);
    setBusy(false);
    if (!res.ok) setError(res.error);
    else router.refresh();
  }

  return (
    <section className="mt-4 border-t border-line pt-4" data-testid="contract-price-steps">
      <h3 className="font-display text-base font-semibold text-ink">
        Degraus de mensalidade
      </h3>
      <p className="text-sm text-mute mb-2">
        Vigência a partir do 1º dia do mês; usado na geração de cobranças.
      </p>
      {error ? (
        <p className="text-sm text-critical" role="alert">
          {error}
        </p>
      ) : null}
      <ul className="text-sm space-y-1 mb-3">
        {steps.map((s) => (
          <li key={s.id}>
            {formatDateBR(s.effectiveFrom)} ·{" "}
            {formatMoneyBR(s.monthlyAmount, { hidden })}
          </li>
        ))}
        {steps.length === 0 ? (
          <li className="text-mute">Nenhum degrau — usa valor base do contrato.</li>
        ) : null}
      </ul>
      <form action={onSubmit} className="flex flex-wrap gap-2 items-end">
        <label className="text-xs grid gap-1">
          Vigência (mês)
          <input
            name="effective_from"
            type="month"
            className="rounded border border-line px-2 py-1"
            required
          />
        </label>
        <label className="text-xs grid gap-1">
          Valor (R$)
          <input
            name="monthly_amount"
            className="rounded border border-line px-2 py-1"
            required
          />
        </label>
        <Button type="submit" size="sm" disabled={busy}>
          Salvar degrau
        </Button>
      </form>
    </section>
  );
}