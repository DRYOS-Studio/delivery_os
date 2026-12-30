"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { updateOperationTaxRateAction } from "@/lib/actions/operation-tax-rate";
import { FinancialPrivacyPercentInput } from "@/components/financial-privacy/FinancialPrivacyMoneyInput";
import {
  financialPrivacySubmitLockFormProps,
  interceptFinancialPrivacyFormSubmit,
  runFinancialPrivacySubmitWithPendingClear,
} from "@/lib/financial-privacy/form-submit";
import { Button } from "@/components/ui/Button";

const inputCn =
  "w-full rounded border border-line bg-cream-paper px-3 py-2 text-sm";

type Props = {
  operationId: string;
  initialTaxRatePct: number | null;
};

export function OperationTaxRateForm({
  operationId,
  initialTaxRatePct,
}: Props): React.JSX.Element {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [taxRatePct, setTaxRatePct] = useState<number | null>(initialTaxRatePct);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(formData: FormData) {
    setError(null);
    setBusy(true);
    const res = await updateOperationTaxRateAction(operationId, formData);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.push(`/operations/${operationId}?tab=custos`);
    router.refresh();
  }

  return (
    <div className="max-w-md space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-display text-lg text-ink font-semibold">
          Alíquota de impostos
        </h1>
        <Link
          href={`/operations/${operationId}?tab=custos`}
          className="text-sm text-oak hover:underline"
        >
          Voltar aos custos
        </Link>
      </div>
      <p className="text-sm text-mute">
        Percentual sobre o MRR (valor cobrado). Edite somente aqui — o formulário
        da operação não altera impostos.
      </p>
      {error && (
        <p className="text-sm text-critical" role="alert">
          {error}
        </p>
      )}
      <form
        ref={formRef}
        {...financialPrivacySubmitLockFormProps()}
        className="grid gap-3"
        onSubmit={(e) => {
          if (!interceptFinancialPrivacyFormSubmit(e)) return;
          e.preventDefault();
          const form = e.currentTarget;
          runFinancialPrivacySubmitWithPendingClear(form, () =>
            onSubmit(new FormData(formRef.current ?? undefined)),
          );
        }}
      >
        <label className="text-sm text-ink" htmlFor="tax_rate_pct">
          Impostos (%)
          <FinancialPrivacyPercentInput
            id="tax_rate_pct"
            name="tax_rate_pct"
            placeholder="0"
            disabled={busy}
            className={`${inputCn} mt-1`}
            numericValue={taxRatePct}
            onNumericValueChange={setTaxRatePct}
            maximumFractionDigits={3}
          />
        </label>
        <div className="flex gap-2">
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? "Salvando…" : "Salvar alíquota"}
          </Button>
          <Link href={`/operations/${operationId}?tab=custos`}>
            <Button type="button" variant="ghost" disabled={busy}>
              Cancelar
            </Button>
          </Link>
        </div>
      </form>
    </div>
  );
}
