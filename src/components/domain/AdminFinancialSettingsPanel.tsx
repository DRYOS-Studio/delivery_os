"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { updateFinancialSettingsAction } from "@/lib/actions/financial-settings";
import type { FinancialSettingsRow } from "@/lib/db/queries/financial-settings";
import { formatDateBR } from "@/lib/utils/date";
import { useFinancialValuesHidden } from "@/components/financial-privacy/FinancialPrivacyProvider";
import { formatMoneyBR } from "@/lib/utils/money";
import { Button } from "@/components/ui/Button";

type Props = {
  settings: FinancialSettingsRow;
};

export function AdminFinancialSettingsPanel({
  settings,
}: Props): React.JSX.Element {
  const hidden = useFinancialValuesHidden();
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
          Atual: {formatMoneyBR(settings.initialCashBalance, { hidden })} em{" "}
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
        action={onSubmit}
        className="grid gap-3 max-w-md"
        onSubmit={(e) => {
          e.preventDefault();
          void onSubmit(new FormData(formRef.current ?? undefined));
        }}
      >
        <label className="text-sm text-ink grid gap-1">
          Saldo inicial (R$)
          <input
            name="initial_cash_balance"
            type="text"
            inputMode="decimal"
            className="rounded border border-line bg-cream-paper px-3 py-2 text-sm"
            defaultValue={
              settings.initialCashBalance !== null
                ? String(settings.initialCashBalance)
                : ""
            }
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
          <input
            name="monthly_profit_goal"
            type="text"
            inputMode="decimal"
            className="rounded border border-line bg-cream-paper px-3 py-2 text-sm"
            defaultValue={String(settings.monthlyProfitGoal)}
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