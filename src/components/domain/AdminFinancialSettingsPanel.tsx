"use client";

import { FinancialPrivacyMoneyInput } from "@/components/financial-privacy/FinancialPrivacyMoneyInput";
import {
  financialPrivacySubmitLockFormProps,
  interceptFinancialPrivacyFormSubmit,
  runFinancialPrivacySubmitWithPendingClear,
} from "@/lib/financial-privacy/form-submit";
import { FinancialValue } from "@/components/financial-privacy/FinancialValue";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { updateFinancialSettingsAction } from "@/lib/actions/financial-settings";
import type { FinancialSettingsRow } from "@/lib/db/queries/financial-settings";
import { formatDateBR } from "@/lib/utils/date";
import { Button } from "@/components/ui/Button";

type Props = {
  settings: FinancialSettingsRow;
};

export function AdminFinancialSettingsPanel({
  settings,
}: Props): React.JSX.Element {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [initialCashBalance, setInitialCashBalance] = useState<number | null>(
    settings.initialCashBalance,
  );
  const [monthlyProfitGoal, setMonthlyProfitGoal] = useState<number | null>(
    settings.monthlyProfitGoal,
  );

  async function onSubmit(formData: FormData) {
    setError(null);
    setBusy(true);
    const res = await updateFinancialSettingsAction(formData);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.refresh();
  }

  return (
    <section
      className="bg-card border border-line rounded p-4 space-y-3"
      data-testid="financial-settings-panel"
    >
      <div>
        <h2 className="font-display text-lg font-semibold text-ink">
          Caixa base
        </h2>
        <p className="text-sm text-mute">
          Saldo de abertura do dia (data de referência ≥ início do extrato
          consolidado no caixa real).
        </p>
      </div>
      {settings.initialCashDate && settings.initialCashBalance !== null && (
        <p className="text-sm text-ink">
          Atual: <FinancialValue kind="currency" value={settings.initialCashBalance} /> em{" "}
          {formatDateBR(settings.initialCashDate)}
        </p>
      )}
      {error && (
        <p className="text-sm text-critical" role="alert">
          {error}
        </p>
      )}
      <form
        ref={formRef}
        {...financialPrivacySubmitLockFormProps()}
        className="grid gap-3 max-w-md"
        onSubmit={(e) => {
          if (!interceptFinancialPrivacyFormSubmit(e)) return;
          e.preventDefault();
          const form = e.currentTarget;
          runFinancialPrivacySubmitWithPendingClear(form, () =>
            onSubmit(new FormData(formRef.current ?? undefined)),
          );
        }}
      >
        <label className="text-sm text-ink grid gap-1">
          Saldo inicial (R$)
          <FinancialPrivacyMoneyInput
            name="initial_cash_balance"
            className="rounded border border-line bg-cream-paper px-3 py-2 text-sm w-full"
            numericValue={initialCashBalance}
            onNumericValueChange={setInitialCashBalance}
          />
        </label>
        <label className="text-sm text-ink grid gap-1">
          Data de abertura (≥)
          <input
            name="initial_cash_date"
            type="date"
            className="rounded border border-line bg-cream-paper px-3 py-2 text-sm"
            defaultValue={settings.initialCashDate ?? ""}
          />
        </label>
        <label className="text-sm text-ink grid gap-1">
          Meta lucro líquido / mês (R$)
          <FinancialPrivacyMoneyInput
            name="monthly_profit_goal"
            className="rounded border border-line bg-cream-paper px-3 py-2 text-sm w-full"
            numericValue={monthlyProfitGoal}
            onNumericValueChange={setMonthlyProfitGoal}
          />
        </label>
        <label className="text-sm text-ink grid gap-1">
          Notas
          <textarea
            name="notes"
            rows={2}
            className="rounded border border-line bg-cream-paper px-3 py-2 text-sm"
            defaultValue={settings.notes ?? ""}
          />
        </label>
        <Button type="submit" disabled={busy}>
          {busy ? "Salvando…" : "Salvar caixa base"}
        </Button>
      </form>
    </section>
  );
}