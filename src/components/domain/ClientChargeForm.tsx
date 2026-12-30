"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { updateClientChargeAction } from "@/lib/actions/client-charges";
import type { ClientChargeRow } from "@/lib/db/queries/client-charges";
import {
  clientChargeNetDue,
  computeDiscountAmount,
  type ClientChargeDiscountKind,
} from "@/lib/utils/client-charge-amount";
import { Button } from "@/components/ui/Button";
import {
  FinancialPrivacyMoneyInput,
  FinancialPrivacyPercentInput,
} from "@/components/financial-privacy/FinancialPrivacyMoneyInput";
import { FinancialValue } from "@/components/financial-privacy/FinancialValue";
import {
  interceptFinancialPrivacyFormSubmit,
  validateFinancialPrivacyControl,
  financialPrivacySubmitLockFormProps,
  runFinancialPrivacySubmitWithPendingClear,
} from "@/lib/financial-privacy/form-submit";
import { canSetChargeBillingStatus } from "@/lib/utils/client-charge-rules";

const inputCn =
  "w-full rounded border border-line bg-cream-paper px-3 py-2 text-sm";

type OperationOption = { id: string; name: string };

type Props = {
  clientId: string;
  charge: ClientChargeRow;
  operationOptions: OperationOption[];
};

export function ClientChargeForm({
  clientId,
  charge,
  operationOptions,
}: Props): React.JSX.Element {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<ClientChargeDiscountKind>(charge.discountKind);
  const [amountNum, setAmountNum] = useState<number | null>(charge.amount);
  const [discountNum, setDiscountNum] = useState<number | null>(
    charge.discountInput,
  );
  const [gatewayFeeNum, setGatewayFeeNum] = useState<number | null>(
    charge.gatewayFee ?? null,
  );
  const [netReceivedNum, setNetReceivedNum] = useState<number | null>(
    charge.netReceived ?? null,
  );

  const canEditBillingStatus =
    canSetChargeBillingStatus(charge.status) &&
    !(charge.paidAmount !== null && charge.paidAmount > 0);

  const previewNet = useMemo(() => {
    const gross = amountNum;
    if (gross === null || !Number.isFinite(gross) || gross <= 0) return 0;
    const disc = computeDiscountAmount(gross, kind, discountNum);
    return clientChargeNetDue(gross, disc);
  }, [amountNum, discountNum, kind]);

  async function onSubmit(formData: FormData) {
    setError(null);
    setBusy(true);
    formData.set("discount_kind", kind);
    const res = await updateClientChargeAction(clientId, charge.id, formData);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.push(`/clients/${clientId}/cobrancas`);
    router.refresh();
  }

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg text-ink font-semibold">Editar cobrança</h2>
        <Link
          href={`/clients/${clientId}/cobrancas`}
          className="text-sm text-oak hover:underline"
        >
          Voltar
        </Link>
      </div>
      {error && (
        <p className="text-sm text-critical" role="alert">
          {error}
        </p>
      )}
      <form
        {...financialPrivacySubmitLockFormProps()}
        className="grid gap-3"
        onSubmit={(e) => {
          if (!interceptFinancialPrivacyFormSubmit(e)) return;
          e.preventDefault();
          const form = e.currentTarget;
          runFinancialPrivacySubmitWithPendingClear(form, () =>
            onSubmit(new FormData(form)),
          );
        }}
      >
        <Field label="Operação" htmlFor="operation_id">
          <select
            id="operation_id"
            name="operation_id"
            defaultValue={charge.operationId ?? ""}
            className={inputCn}
            disabled={busy}
          >
            <option value="">Sem operação vinculada</option>
            {operationOptions.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Valor bruto (R$)" htmlFor="amount" required>
          <FinancialPrivacyMoneyInput
            id="amount"
            name="amount"
            required
            numericValue={amountNum}
            onNumericValueChange={setAmountNum}
            className={inputCn}
            disabled={busy}
          />
        </Field>
        <Field label="Desconto" htmlFor="discount_kind">
          <select
            id="discount_kind"
            name="discount_kind"
            className={inputCn}
            value={kind}
            onChange={(e) => {
              const nextKind = e.target.value as ClientChargeDiscountKind;
              if (nextKind === kind) return;
              if (kind !== "none") {
                const formEl = e.currentTarget.closest("form");
                const discountEl = formEl?.querySelector(
                  '#discount_input[data-financial-privacy-field="true"]',
                );
                if (discountEl && !validateFinancialPrivacyControl(discountEl)) {
                  e.target.value = kind;
                  return;
                }
              }
              setKind(nextKind);
            }}
            disabled={busy}
          >
            <option value="none">Sem desconto</option>
            <option value="fixed">Valor (R$)</option>
            <option value="percent">Percentual (%)</option>
          </select>
        </Field>
        {kind !== "none" && (
          <Field
            label={kind === "percent" ? "Percentual (%)" : "Valor do desconto (R$)"}
            htmlFor="discount_input"
          >
            {kind === "percent" ? (
              <FinancialPrivacyPercentInput
                id="discount_input"
                name="discount_input"
                numericValue={discountNum}
                onNumericValueChange={setDiscountNum}
                maximumFractionDigits={4}
                className={inputCn}
                disabled={busy}
              />
            ) : (
              <FinancialPrivacyMoneyInput
                id="discount_input"
                name="discount_input"
                numericValue={discountNum}
                onNumericValueChange={setDiscountNum}
                className={inputCn}
                disabled={busy}
              />
            )}
          </Field>
        )}
        <p className="text-sm text-mute">
          Valor líquido:{" "}
          <span className="font-mono text-ink font-semibold">
            <FinancialValue kind="currency" value={previewNet} />
          </span>
        </p>
        {canEditBillingStatus && (
          <Field label="Status" htmlFor="status">
            <select
              id="status"
              name="status"
              className={inputCn}
              defaultValue={charge.status}
              disabled={busy}
            >
              <option value="prevista">Prevista</option>
              <option value="emitida">Emitida</option>
            </select>
          </Field>
        )}
        <Field label="Competência" htmlFor="competence" required>
          <input
            id="competence"
            name="competence"
            type="date"
            required
            defaultValue={charge.competence}
            className={inputCn}
            disabled={busy}
          />
        </Field>
        <Field label="Vencimento" htmlFor="due_date" required>
          <input
            id="due_date"
            name="due_date"
            type="date"
            required
            defaultValue={charge.dueDate}
            className={inputCn}
            disabled={busy}
          />
        </Field>
        {(charge.paidAmount ?? 0) > 0 && (
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Taxa gateway (R$)" htmlFor="gateway_fee">
              <FinancialPrivacyMoneyInput
                id="gateway_fee"
                name="gateway_fee"
                numericValue={gatewayFeeNum}
                onNumericValueChange={setGatewayFeeNum}
                className={inputCn}
                disabled={busy}
              />
            </Field>
            <Field label="Líquido em caixa (R$)" htmlFor="net_received">
              <FinancialPrivacyMoneyInput
                id="net_received"
                name="net_received"
                numericValue={netReceivedNum}
                onNumericValueChange={setNetReceivedNum}
                className={inputCn}
                disabled={busy}
              />
            </Field>
            <Field label="Data em caixa" htmlFor="settled_at">
              <input
                id="settled_at"
                name="settled_at"
                type="date"
                defaultValue={charge.settledAt ?? charge.paidAt ?? ""}
                className={inputCn}
                disabled={busy}
              />
            </Field>
          </div>
        )}
        <Field label="Descrição / observações" htmlFor="notes">
          <textarea
            id="notes"
            name="notes"
            rows={3}
            defaultValue={charge.notes ?? ""}
            className={inputCn}
            disabled={busy}
          />
        </Field>
        <Button type="submit" variant="sage" disabled={busy} className="min-h-[44px]">
          {busy ? "Salvando…" : "Salvar cobrança"}
        </Button>
      </form>
    </div>
  );
}

function Field({
  label,
  htmlFor,
  required,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <div>
      <label htmlFor={htmlFor} className="block text-xs text-mute mb-1">
        {label}
        {required ? " *" : ""}
      </label>
      {children}
    </div>
  );
}
