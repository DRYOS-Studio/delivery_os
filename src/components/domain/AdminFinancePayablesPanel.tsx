"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  createCompanyPayableAction,
  generateNextMonthCompanyPayableAction,
  markCompanyPayablePaidAction,
  deleteCompanyPayableAction,
  undoCompanyPayablePaidAction,
  updateDisbursementDueDateAction,
  voidCompanyPayableAction,
} from "@/lib/actions/company-payables";
import {
  markClientChargeDisbursementPaidAction,
  undoClientChargeDisbursementPaidAction,
} from "@/lib/actions/client-charge-disbursements";
import type {
  AdminPayableRow,
  AdminPayablesSummary,
} from "@/lib/db/queries/admin-finance-payables";
import { matchesDefaultFinanceMonthView } from "@/lib/utils/admin-finance-view";
import {
  payableStatusLabel,
  type PayableUiStatus,
} from "@/lib/utils/finance-payable-status";
import { calendarDateLocalToday } from "@/lib/utils/calendar-date";
import { formatDateBR } from "@/lib/utils/date";
import { formatMoneyBR } from "@/lib/utils/money";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";

type Props = {
  rows: AdminPayableRow[];
  summary: AdminPayablesSummary;
  clientOptions: { id: string; name: string }[];
  partnerOptions: { id: string; name: string }[];
};

export function AdminFinancePayablesPanel({
  rows,
  summary,
  clientOptions,
  partnerOptions,
}: Props): React.JSX.Element {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [clientId, setClientId] = useState("");
  const [status, setStatus] = useState("");
  const [origin, setOrigin] = useState("");
  const [partnerId, setPartnerId] = useState("");
  const [dueFrom, setDueFrom] = useState("");
  const [dueTo, setDueTo] = useState("");
  const [customRange, setCustomRange] = useState(false);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      const isOverdue = !r.paidAt && r.dueDate < summary.asOfDate;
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
      if (status && r.uiStatus !== status) return false;
      if (origin === "forecast" && !r.isForecast) return false;
      if (origin && origin !== "forecast" && r.origin !== origin) return false;
      if (partnerId && r.referralPartnerId !== partnerId) return false;
      return true;
    });
  }, [
    rows,
    clientId,
    status,
    origin,
    partnerId,
    dueFrom,
    dueTo,
    customRange,
    summary.asOfDate,
    summary.monthStart,
    summary.monthEnd,
  ]);

  async function onMarkDisbursementPaid(
    client: string,
    disbursementId: string,
    form: HTMLFormElement,
  ) {
    setError(null);
    setBusy(`pay-d-${disbursementId}`);
    const fd = new FormData(form);
    fd.set("disbursement_id", disbursementId);
    const res = await markClientChargeDisbursementPaidAction(client, fd);
    setBusy(null);
    if (!res.ok) setError(res.error);
    else router.refresh();
  }

  async function onUndoDisbursement(client: string, id: string) {
    setBusy(`undo-d-${id}`);
    const res = await undoClientChargeDisbursementPaidAction(client, id);
    setBusy(null);
    if (!res.ok) setError(res.error);
    else router.refresh();
  }

  async function onMarkCompanyPaid(id: string, form: HTMLFormElement) {
    setBusy(`pay-c-${id}`);
    const res = await markCompanyPayablePaidAction(id, new FormData(form));
    setBusy(null);
    if (!res.ok) setError(res.error);
    else router.refresh();
  }

  async function onUndoCompany(id: string) {
    setBusy(`undo-c-${id}`);
    const res = await undoCompanyPayablePaidAction(id);
    setBusy(null);
    if (!res.ok) setError(res.error);
    else router.refresh();
  }

  async function onVoidCompany(id: string) {
    if (!globalThis.confirm("Anular esta conta? Ela some da lista.")) return;
    setBusy(`void-${id}`);
    const res = await voidCompanyPayableAction(id);
    setBusy(null);
    if (!res.ok) setError(res.error);
    else router.refresh();
  }

  async function onDeleteCompany(id: string) {
    if (
      !globalThis.confirm(
        "Excluir permanentemente este lançamento? Não dá para desfazer.",
      )
    ) {
      return;
    }
    setBusy(`del-c-${id}`);
    const res = await deleteCompanyPayableAction(id);
    setBusy(null);
    if (!res.ok) setError(res.error);
    else router.refresh();
  }

  async function onGenerateNext(id: string) {
    setBusy(`gen-${id}`);
    const res = await generateNextMonthCompanyPayableAction(id);
    setBusy(null);
    if (!res.ok) setError(res.error);
    else router.refresh();
  }

  async function onCreateCompany(form: HTMLFormElement) {
    setBusy("create");
    const res = await createCompanyPayableAction(new FormData(form));
    setBusy(null);
    if (!res.ok) setError(res.error);
    else {
      setShowCreate(false);
      router.refresh();
    }
  }

  async function onUpdateDisbursementDue(id: string, form: HTMLFormElement) {
    const fd = new FormData(form);
    fd.set("disbursement_id", id);
    setBusy(`due-${id}`);
    const res = await updateDisbursementDueDateAction(fd);
    setBusy(null);
    if (!res.ok) setError(res.error);
    else router.refresh();
  }

  return (
    <div className="space-y-6" data-testid="finance-payables">
      <SummaryStrip summary={summary} />
      {error && (
        <p className="text-sm text-critical" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3 items-end bg-card border border-line rounded p-4">
        <FilterSelect label="Cliente" value={clientId} onChange={setClientId}>
          <option value="">Todos</option>
          {clientOptions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect label="Status" value={status} onChange={setStatus}>
          <option value="">Todos</option>
          <option value="prevista">Prevista</option>
          <option value="a_pagar">A pagar</option>
          <option value="atrasada">Atrasada</option>
          <option value="paga">Paga</option>
        </FilterSelect>
        <FilterSelect label="Origem" value={origin} onChange={setOrigin}>
          <option value="">Todas</option>
          <option value="disbursement">Recebimento</option>
          <option value="company">Dryos</option>
          <option value="forecast">Projeção</option>
        </FilterSelect>
        <FilterSelect label="Parceiro" value={partnerId} onChange={setPartnerId}>
          <option value="">Todos</option>
          {partnerOptions.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </FilterSelect>
        <label className="text-xs text-mute">
          Vencimento de
          <input
            type="date"
            value={dueFrom}
            onChange={(e) => {
              setCustomRange(true);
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
              setCustomRange(true);
              setDueTo(e.target.value);
            }}
            className="mt-1 block rounded border border-line bg-cream-paper px-2 py-1.5 text-sm"
          />
        </label>
        {customRange && (
          <button
            type="button"
            className="text-sm text-oak hover:underline"
            onClick={() => {
              setDueFrom("");
              setDueTo("");
              setCustomRange(false);
            }}
          >
            Voltar ao mês atual + atrasadas
          </button>
        )}
        <Button
          type="button"
          variant="ghost"
          className="ml-auto"
          onClick={() => setShowCreate((v) => !v)}
        >
          Lançar conta Dryos
        </Button>
      </div>

      {showCreate && (
        <form
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-card border border-line rounded p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void onCreateCompany(e.currentTarget);
          }}
        >
          <input
            name="description"
            required
            placeholder="Descrição"
            className="rounded border border-line px-2 py-1.5 text-sm"
          />
          <select
            name="category"
            required
            defaultValue="servicos"
            className="rounded border border-line px-2 py-1.5 text-sm"
          >
            <option value="ferramentas">Ferramentas</option>
            <option value="servicos">Serviços</option>
            <option value="time">Time</option>
            <option value="impostos">Impostos</option>
            <option value="outros">Outros</option>
          </select>
          <input
            name="amount"
            type="number"
            step="0.01"
            required
            placeholder="Valor"
            className="rounded border border-line px-2 py-1.5 text-sm"
          />
          <input
            name="due_date"
            type="date"
            required
            defaultValue={calendarDateLocalToday()}
            className="rounded border border-line px-2 py-1.5 text-sm"
          />
          <select
            name="client_id"
            className="rounded border border-line px-2 py-1.5 text-sm"
          >
            <option value="">Cliente (opcional)</option>
            {clientOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            name="notes"
            placeholder="Observações"
            className="rounded border border-line px-2 py-1.5 text-sm sm:col-span-2"
          />
          <label className="flex items-center gap-2 text-sm text-mute">
            <input type="checkbox" name="recurrence_monthly" value="1" />
            Recorrente mensal
          </label>
          <Button type="submit" variant="sage" disabled={busy !== null}>
            Salvar
          </Button>
        </form>
      )}

      <div className="overflow-x-auto border border-line rounded">
        <table className="w-full text-sm min-w-[1000px]">
          <thead className="bg-cream-paper text-left text-mute font-mono text-[10px] uppercase">
            <tr>
              <th className="px-3 py-2">A quem pagar</th>
              <th className="px-3 py-2">Origem</th>
              <th className="px-3 py-2">Categoria</th>
              <th className="px-3 py-2">Cliente / Operação</th>
              <th className="px-3 py-2">Vencimento</th>
              <th className="px-3 py-2 text-right">Valor</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Pago em</th>
              <th className="px-3 py-2">Ações</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => {
              const overdue = !r.paidAt && r.dueDate < summary.asOfDate;
              return (
                <tr
                  key={r.id}
                  className={`border-t border-line ${overdue ? "bg-critical/5" : ""}`}
                >
                  <td className={`px-3 py-2 ${overdue ? "text-critical" : ""}`}>
                    {r.payee}
                  </td>
                  <td className="px-3 py-2 text-mute text-xs">
                    {r.origin === "disbursement" ? "Recebimento" : "Dryos"}
                  </td>
                  <td className="px-3 py-2 text-xs">{r.category}</td>
                  <td className="px-3 py-2 text-xs text-mute">
                    {r.clientName ?? "—"}
                    {r.operationName ? ` · ${r.operationName}` : ""}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs">
                    {formatDateBR(r.dueDate)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono">
                    {formatMoneyBR(r.amount)}
                  </td>
                  <td className="px-3 py-2">
                    <StatusPill status={r.uiStatus} overdue={overdue} />
                  </td>
                  <td className="px-3 py-2 font-mono text-xs">
                    {r.paidAt ? formatDateBR(r.paidAt) : "—"}
                  </td>
                  <td className="px-3 py-2 space-y-2 min-w-[220px]">
                    {r.origin === "disbursement" && r.clientId && (
                      <Link
                        href={`/clients/${r.clientId}/cobrancas`}
                        className="text-xs text-oak hover:underline block"
                      >
                        Abrir origem
                      </Link>
                    )}
                    {r.origin === "company" && (
                      <button
                        type="button"
                        className="text-xs text-mute hover:underline block"
                        disabled={busy !== null}
                        onClick={() => void onVoidCompany(r.sourceId)}
                      >
                        Anular
                      </button>
                    )}
                    {r.origin === "company" && !r.isForecast && !r.paidAt && (
                      <button
                        type="button"
                        className="text-xs text-critical hover:underline block"
                        disabled={busy !== null}
                        onClick={() => void onDeleteCompany(r.sourceId)}
                      >
                        Excluir
                      </button>
                    )}
                    {r.companyPayable?.recurrenceMonthly && (
                      <button
                        type="button"
                        className="text-xs text-oak hover:underline block"
                        disabled={busy !== null}
                        onClick={() => void onGenerateNext(r.sourceId)}
                      >
                        Gerar próximo mês
                      </button>
                    )}
                    {r.origin === "disbursement" &&
                      !r.paidAt &&
                      r.disbursementCategory === "outros" &&
                      !r.referralPartnerId && (
                        <form
                          className="flex gap-1 items-center"
                          onSubmit={(e) => {
                            e.preventDefault();
                            void onUpdateDisbursementDue(
                              r.sourceId,
                              e.currentTarget,
                            );
                          }}
                        >
                          <input
                            type="date"
                            name="due_date"
                            defaultValue={r.dueDate}
                            className="rounded border border-line px-1 text-xs"
                          />
                          <button
                            type="submit"
                            className="text-[10px] text-oak hover:underline"
                          >
                            Venc.
                          </button>
                        </form>
                      )}
                    {!r.isForecast &&
                      r.origin === "disbursement" &&
                      !r.paidAt &&
                      r.clientId && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void onMarkDisbursementPaid(
                            r.clientId!,
                            r.sourceId,
                            e.currentTarget,
                          );
                        }}
                      >
                        <input
                          type="date"
                          name="paid_at"
                          defaultValue={calendarDateLocalToday()}
                          className="rounded border border-line px-1 text-xs mb-1 block"
                        />
                        <Button type="submit" variant="sage" className="text-xs min-h-8">
                          Marcar pago
                        </Button>
                      </form>
                    )}
                    {r.origin === "disbursement" && r.paidAt && r.clientId && (
                      <button
                        type="button"
                        className="text-xs text-oak hover:underline"
                        disabled={busy !== null}
                        onClick={() => void onUndoDisbursement(r.clientId!, r.sourceId)}
                      >
                        Desfazer
                      </button>
                    )}
                    {r.origin === "company" && !r.paidAt && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void onMarkCompanyPaid(r.sourceId, e.currentTarget);
                        }}
                      >
                        <input
                          type="date"
                          name="paid_at"
                          defaultValue={calendarDateLocalToday()}
                          className="rounded border border-line px-1 text-xs mb-1 block"
                        />
                        <input
                          name="paid_amount"
                          type="number"
                          step="0.01"
                          defaultValue={r.amount}
                          className="rounded border border-line px-1 text-xs mb-1 block"
                        />
                        <input
                          name="payment_method"
                          placeholder="Forma"
                          className="rounded border border-line px-1 text-xs mb-1 block"
                        />
                        <Button type="submit" variant="sage" className="text-xs min-h-8">
                          Marcar pago
                        </Button>
                      </form>
                    )}
                    {r.origin === "company" && r.paidAt && (
                      <button
                        type="button"
                        className="text-xs text-oak hover:underline"
                        disabled={busy !== null}
                        onClick={() => void onUndoCompany(r.sourceId)}
                      >
                        Desfazer
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <p className="p-4 text-sm text-mute">Nenhuma conta neste filtro.</p>
        )}
      </div>
    </div>
  );
}

function StatusPill({
  status,
  overdue,
}: {
  status: PayableUiStatus;
  overdue: boolean;
}): React.JSX.Element {
  const variant =
    status === "paga"
      ? "sage"
      : status === "prevista"
        ? "neutral"
        : overdue
          ? "critical"
          : "warning";
  return <Pill variant={variant}>{payableStatusLabel(status)}</Pill>;
}

function SummaryStrip({
  summary,
}: {
  summary: AdminPayablesSummary;
}): React.JSX.Element {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      <Metric
        label="Confirmado a pagar"
        value={summary.toPayConfirmedThisMonth}
        hint={`Vencimento ${formatDateBR(summary.monthStart)} – ${formatDateBR(summary.monthEnd)}`}
      />
      <Metric
        label="Previsto no mês"
        value={summary.forecastThisMonth}
        hint="Custos, imposto e comissões ainda não lançados"
      />
      <Metric
        label="Pago no mês"
        value={summary.paidThisMonth}
        hint="Por data de pagamento"
      />
      <Metric
        label="Em atraso (confirmado)"
        value={summary.overdueTotal}
        critical={summary.overdueTotal > 0}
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
        {formatMoneyBR(value)}
      </p>
      {hint && <p className="text-[10px] text-mute mt-1">{hint}</p>}
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <label className="text-xs text-mute">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 block rounded border border-line bg-cream-paper px-2 py-1.5 text-sm"
      >
        {children}
      </select>
    </label>
  );
}
