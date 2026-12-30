"use client";

import { FinancialPrivacyMoneyInput } from "@/components/financial-privacy/FinancialPrivacyMoneyInput";
import { FinancialValue } from "@/components/financial-privacy/FinancialValue";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  markClientChargePaidAction,
  undoClientChargePaymentAction,
} from "@/lib/actions/client-charges";
import type { AdminReceivableRow, AdminReceivablesSummary } from "@/lib/db/queries/admin-finance-receivables";
import { clientChargeStatusLabel } from "@/lib/utils/client-charge-status";
import {
  canUndoClientChargePayment,
  chargeHasPaymentRecorded,
} from "@/lib/utils/client-charge-rules";
import { matchesDefaultFinanceMonthView } from "@/lib/utils/admin-finance-view";
import { calendarDateLocalToday } from "@/lib/utils/calendar-date";
import { formatDateBR } from "@/lib/utils/date";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import {
  financialPrivacySubmitLockFormProps,
  runFinancialPrivacySubmitWithPendingClear,
} from "@/lib/financial-privacy/form-submit";

const TYPE_LABEL: Record<AdminReceivableRow["chargeType"], string> = {
  mensalidade: "Mensalidade",
  implantacao: "Implantação",
  avulsa: "Avulsa",
};

type Props = {
  rows: AdminReceivableRow[];
  summary: AdminReceivablesSummary;
  clientOptions: { id: string; name: string }[];
};

export function AdminFinanceReceivablesPanel({
  rows,
  summary,
  clientOptions,
}: Props): React.JSX.Element {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [clientId, setClientId] = useState("");
  const [status, setStatus] = useState("");
  const [chargeType, setChargeType] = useState("");
  const [dueFrom, setDueFrom] = useState("");
  const [dueTo, setDueTo] = useState("");
  const [customRange, setCustomRange] = useState(false);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      const isOverdue =
        r.effectiveStatus === "atrasada" && r.openAmount > 0;
      if (!customRange && !dueFrom && !dueTo) {
        if (
          !matchesDefaultFinanceMonthView(
            r.dueDate,
            isOverdue,
            summary.monthStart,
            summary.monthEnd,
          )
        ) {
          return false;
        }
      } else {
        if (dueFrom && r.dueDate < dueFrom) return false;
        if (dueTo && r.dueDate > dueTo) return false;
      }
      if (clientId && r.clientId !== clientId) return false;
      if (status && r.effectiveStatus !== status) return false;
      if (chargeType && r.chargeType !== chargeType) return false;
      return true;
    });
  }, [
    rows,
    clientId,
    status,
    chargeType,
    dueFrom,
    dueTo,
    customRange,
    summary.monthStart,
    summary.monthEnd,
  ]);

  async function onMarkPaid(chargeId: string, client: string, form: HTMLFormElement) {
    setError(null);
    setBusy(`pay-${chargeId}`);
    const res = await markClientChargePaidAction(client, chargeId, new FormData(form));
    setBusy(null);
    if (!res.ok) setError(res.error);
    else router.refresh();
  }

  async function onUndo(chargeId: string, client: string) {
    if (!globalThis.confirm("Desfazer o recebimento desta cobrança?")) return;
    setBusy(`undo-${chargeId}`);
    const res = await undoClientChargePaymentAction(client, chargeId);
    setBusy(null);
    if (!res.ok) setError(res.error);
    else router.refresh();
  }

  return (
    <div className="space-y-6" data-testid="finance-receivables">
      <SummaryStrip summary={summary} />
      {error && (
        <p className="text-sm text-critical" role="alert">
          {error}
        </p>
      )}
      <Filters
        clientOptions={clientOptions}
        clientId={clientId}
        setClientId={setClientId}
        status={status}
        setStatus={setStatus}
        chargeType={chargeType}
        setChargeType={setChargeType}
        dueFrom={dueFrom}
        setDueFrom={setDueFrom}
        dueTo={dueTo}
        setDueTo={setDueTo}
        customRange={customRange}
        onCustomRange={() => setCustomRange(true)}
        onResetRange={() => {
          setDueFrom("");
          setDueTo("");
          setCustomRange(false);
        }}
      />
      <div className="overflow-x-auto border border-line rounded">
        <table className="w-full text-sm min-w-[960px]">
          <thead className="bg-cream-paper text-left text-mute font-mono text-[10px] uppercase">
            <tr>
              <th className="px-3 py-2">Cliente</th>
              <th className="px-3 py-2">Operação</th>
              <th className="px-3 py-2">Tipo</th>
              <th className="px-3 py-2">Competência</th>
              <th className="px-3 py-2">Vencimento</th>
              <th className="px-3 py-2 text-right">Líquido</th>
              <th className="px-3 py-2 text-right">Pago</th>
              <th className="px-3 py-2 text-right">Em aberto</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Forma</th>
              <th className="px-3 py-2">Ações</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => {
              const overdue =
                r.effectiveStatus === "atrasada" && r.openAmount > 0;
              const canUndo = canUndoClientChargePayment(r);
              const hasPay = chargeHasPaymentRecorded(r);
              return (
                <tr
                  key={r.id}
                  className={`border-t border-line ${overdue ? "bg-critical/5 text-critical" : ""}`}
                >
                  <td className="px-3 py-2">
                    <Link
                      href={`/clients/${r.clientId}/cobrancas`}
                      className="hover:underline text-ink"
                    >
                      {r.clientName}
                    </Link>
                  </td>
                  <td className="px-3 py-2 text-mute">{r.operationName ?? "—"}</td>
                  <td className="px-3 py-2">{TYPE_LABEL[r.chargeType]}</td>
                  <td className="px-3 py-2 font-mono text-xs">
                    {formatDateBR(r.competence)}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs">
                    {formatDateBR(r.dueDate)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono">
                    <FinancialValue kind="currency" value={r.netDue} />
                  </td>
                  <td className="px-3 py-2 text-right font-mono">
                    <FinancialValue kind="currency" value={r.paidAmount ?? 0} />
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-semibold">
                    <FinancialValue kind="currency" value={r.openAmount} />
                  </td>
                  <td className="px-3 py-2">
                    <Pill variant={overdue ? "critical" : r.effectiveStatus === "paga" ? "sage" : "warning"}>
                      {clientChargeStatusLabel(r.effectiveStatus)}
                    </Pill>
                  </td>
                  <td className="px-3 py-2 text-mute text-xs">
                    {r.paymentMethod ?? "—"}
                  </td>
                  <td className="px-3 py-2 space-y-2 min-w-[200px]">
                    <Link
                      href={`/clients/${r.clientId}/cobrancas`}
                      className="text-xs text-oak hover:underline block"
                    >
                      Abrir no cliente
                    </Link>
                    {canUndo && (
                      <button
                        type="button"
                        className="text-xs text-oak hover:underline block"
                        disabled={busy !== null}
                        onClick={() => void onUndo(r.id, r.clientId)}
                      >
                        Desfazer recebimento
                      </button>
                    )}
                    {r.effectiveStatus !== "paga" &&
                      r.effectiveStatus !== "cancelada" && (
                        <form
                          {...financialPrivacySubmitLockFormProps()}
                          className="flex flex-col gap-1"
                          onSubmit={(e) => {
                            e.preventDefault();
                            const form = e.currentTarget;
                            runFinancialPrivacySubmitWithPendingClear(form, () =>
                              onMarkPaid(r.id, r.clientId, form),
                            );
                          }}
                        >
                          <input
                            type="date"
                            name="paid_at"
                            defaultValue={calendarDateLocalToday()}
                            className="rounded border border-line px-1 py-0.5 text-xs"
                          />
                          <MarkPaidAmountInput
                            key={r.id}
                            name="paid_amount"
                            defaultAmount={r.openAmount}
                            className="rounded border border-line px-1 py-0.5 text-xs w-24"
                          />
                          <input
                            name="payment_method"
                            placeholder="Forma"
                            className="rounded border border-line px-1 py-0.5 text-xs"
                          />
                          <input
                            type="date"
                            name="settled_at"
                            title="Data em caixa"
                            className="rounded border border-line px-1 py-0.5 text-xs"
                          />
                          <GatewayFeeInput className="rounded border border-line px-1 py-0.5 text-xs" />
                          <Button
                            type="submit"
                            variant="sage"
                            className="text-xs min-h-8"
                            disabled={busy !== null}
                          >
                            Marcar paga
                          </Button>
                        </form>
                      )}
                    {hasPay && r.effectiveStatus === "paga" && (
                      <span className="text-[10px] text-mute">Quitada</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <p className="p-4 text-sm text-mute">Nenhuma cobrança neste filtro.</p>
        )}
      </div>
    </div>
  );
}

function SummaryStrip({
  summary,
}: {
  summary: AdminReceivablesSummary;
}): React.JSX.Element {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <Metric
        label="A receber no mês"
        value={summary.toReceiveThisMonth}
        hint={`Vencimento ${formatDateBR(summary.monthStart)} – ${formatDateBR(summary.monthEnd)}`}
      />
      <Metric
        label="Recebido no mês"
        value={summary.receivedThisMonth}
        hint="Por data de pagamento"
      />
      <Metric
        label="Em atraso"
        value={summary.overdueTotal}
        critical={summary.overdueTotal > 0}
        hint="Todo saldo vencido"
      />
    </div>
  );
}

function Metric({
  label,
  value,
  hint,
  critical,
}: {
  label: string;
  value: number;
  hint?: string;
  critical?: boolean;
}): React.JSX.Element {

  return (
    <div className="bg-card border border-line rounded p-4">
      <p className="font-mono text-[10px] uppercase text-mute">{label}</p>
      <p
        className={`font-display text-2xl font-semibold ${critical ? "text-critical" : "text-ink"}`}
      >
        <FinancialValue kind="currency" value={value} />
      </p>
      {hint && <p className="text-[10px] text-mute mt-1">{hint}</p>}
    </div>
  );
}

function Filters({
  clientOptions,
  clientId,
  setClientId,
  status,
  setStatus,
  chargeType,
  setChargeType,
  dueFrom,
  setDueFrom,
  dueTo,
  setDueTo,
  customRange,
  onCustomRange,
  onResetRange,
}: {
  clientOptions: { id: string; name: string }[];
  clientId: string;
  setClientId: (v: string) => void;
  status: string;
  setStatus: (v: string) => void;
  chargeType: string;
  setChargeType: (v: string) => void;
  dueFrom: string;
  setDueFrom: (v: string) => void;
  dueTo: string;
  setDueTo: (v: string) => void;
  customRange: boolean;
  onCustomRange: () => void;
  onResetRange: () => void;
}): React.JSX.Element {
  return (
    <div className="flex flex-wrap gap-3 items-end bg-card border border-line rounded p-4">
      <label className="text-xs text-mute">
        Cliente
        <select
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
          className="mt-1 block rounded border border-line bg-cream-paper px-2 py-1.5 text-sm"
        >
          <option value="">Todos</option>
          {clientOptions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="text-xs text-mute">
        Status
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="mt-1 block rounded border border-line bg-cream-paper px-2 py-1.5 text-sm"
        >
          <option value="">Todos</option>
          <option value="prevista">Prevista</option>
          <option value="emitida">Emitida</option>
          <option value="atrasada">Atrasada</option>
          <option value="paga">Paga</option>
        </select>
      </label>
      <label className="text-xs text-mute">
        Tipo
        <select
          value={chargeType}
          onChange={(e) => setChargeType(e.target.value)}
          className="mt-1 block rounded border border-line bg-cream-paper px-2 py-1.5 text-sm"
        >
          <option value="">Todos</option>
          <option value="mensalidade">Mensalidade</option>
          <option value="implantacao">Implantação</option>
          <option value="avulsa">Avulsa</option>
        </select>
      </label>
      <label className="text-xs text-mute">
        Vencimento de
        <input
          type="date"
          value={dueFrom}
          onChange={(e) => {
            onCustomRange();
            setDueFrom(e.target.value);
          }}
          className="mt-1 block rounded border border-line bg-cream-paper px-2 py-1.5 text-sm"
        />
      </label>
      <label className="text-xs text-mute">
        até
        <input
          type="date"
          value={dueTo}
          onChange={(e) => {
            onCustomRange();
            setDueTo(e.target.value);
          }}
          className="mt-1 block rounded border border-line bg-cream-paper px-2 py-1.5 text-sm"
        />
      </label>
      {customRange && (
        <button
          type="button"
          className="text-sm text-oak hover:underline"
          onClick={onResetRange}
        >
          Voltar ao mês atual + atrasadas
        </button>
      )}
    </div>
  );
}

function GatewayFeeInput({ className }: { className?: string }): React.JSX.Element {
  const [fee, setFee] = useState<number | null>(null);
  return (
    <FinancialPrivacyMoneyInput
      name="gateway_fee"
      numericValue={fee}
      onNumericValueChange={setFee}
      placeholder="Taxa gateway"
      className={className}
    />
  );
}

function MarkPaidAmountInput({
  name,
  defaultAmount,
  className,
}: {
  name: string;
  defaultAmount: number;
  className?: string;
}): React.JSX.Element {
  const [amount, setAmount] = useState<number | null>(defaultAmount);
  return (
    <FinancialPrivacyMoneyInput
      name={name}
      className={className}
      numericValue={amount}
      onNumericValueChange={setAmount}
    />
  );
}
