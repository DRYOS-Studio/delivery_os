"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ClientChargeDisbursementsPanel } from "@/components/domain/ClientChargeDisbursementsPanel";
import type { ClientContractRow } from "@/lib/db/queries/client-contracts";
import type { ClientChargeRow } from "@/lib/db/queries/client-charges";
import type { ClientChargeDisbursementRow } from "@/lib/db/queries/client-charge-disbursements";
import type { ReferralPartnerRow } from "@/lib/db/queries/referral-partners";
import {
  cancelClientChargeAction,
  deleteClientChargeAction,
  createClientChargeAction,
  generateClientChargesAction,
  markClientChargePaidAction,
  undoClientChargePaymentAction,
} from "@/lib/actions/client-charges";
import { Button } from "@/components/ui/Button";
import { RowDeleteButton } from "@/components/domain/RowDeleteButton";
import { RowEditLink } from "@/components/domain/RowEditLink";
import { Pill } from "@/components/ui/Pill";
import { clientChargeStatusLabel } from "@/lib/utils/client-charge-status";
import {
  canHardDeleteClientCharge,
  canUndoClientChargePayment,
  chargeHasPaymentRecorded,
} from "@/lib/utils/client-charge-rules";
import {
  chargeShowsDiscountBreakdown,
  competenceDiffersFromDueMonth,
  groupClientChargesForDisplay,
} from "@/lib/utils/client-charges-display";
import { summarizeClientCash } from "@/lib/utils/client-cash-summary";
import { calendarDateLocalToday } from "@/lib/utils/calendar-date";
import { formatDateBR } from "@/lib/utils/date";
import { FinancialPrivacyMoneyInput } from "@/components/financial-privacy/FinancialPrivacyMoneyInput";
import { FinancialValue } from "@/components/financial-privacy/FinancialValue";
import {
  financialPrivacySubmitLockFormProps,
  interceptFinancialPrivacyFormSubmit,
  runFinancialPrivacySubmitWithPendingClear,
} from "@/lib/financial-privacy/form-submit";

type Props = {
  clientId: string;
  charges: ClientChargeRow[];
  contracts: ClientContractRow[];
  registeredMrr: number;
  partners?: Pick<ReferralPartnerRow, "id" | "name">[];
  disbursements?: ClientChargeDisbursementRow[];
};

const TYPE_LABEL: Record<ClientChargeRow["chargeType"], string> = {
  mensalidade: "Mensalidade",
  implantacao: "Implantação",
  avulsa: "Avulsa",
};

const fieldCn =
  "mt-1 w-full rounded border border-line bg-cream-paper px-2 py-1.5 text-sm block";

function statusVariant(
  status: ClientChargeRow["effectiveStatus"],
): "sage" | "warning" | "critical" | "neutral" | "oak" {
  switch (status) {
    case "paga":
      return "sage";
    case "atrasada":
      return "critical";
    case "emitida":
      return "warning";
    case "cancelada":
      return "neutral";
    default:
      return "oak";
  }
}

export function ClientChargesSection({
  clientId,
  charges,
  contracts,
  registeredMrr,
  partners = [],
  disbursements = [],
}: Props): React.JSX.Element {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [createAmount, setCreateAmount] = useState<number | null>(null);
  const [payFormChargeId, setPayFormChargeId] = useState<string | null>(null);
  const summary = summarizeClientCash(charges);
  const chargeGroups = useMemo(
    () => groupClientChargesForDisplay(charges),
    [charges],
  );
  const vigenteContracts = contracts.filter((c) => c.status === "vigente");
  const contractsMrr = vigenteContracts.reduce(
    (s, c) => s + (c.monthlyValue ?? 0),
    0,
  );

  async function onGenerate(contractId: string) {
    setError(null);
    setBusy(`gen-${contractId}`);
    const res = await generateClientChargesAction(clientId, contractId, 12);
    setBusy(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.refresh();
  }

  async function onMarkPaid(chargeId: string, form: HTMLFormElement) {
    setError(null);
    setBusy(`pay-${chargeId}`);
    const res = await markClientChargePaidAction(
      clientId,
      chargeId,
      new FormData(form),
    );
    setBusy(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setPayFormChargeId(null);
    router.refresh();
  }

  async function onDelete(chargeId: string) {
    setBusy(`del-${chargeId}`);
    const res = await deleteClientChargeAction(clientId, chargeId);
    setBusy(null);
    if (!res.ok) setError(res.error);
    else router.refresh();
  }

  async function onCancel(chargeId: string) {
    if (
      !globalThis.confirm(
        "Cancelar esta cobrança? Ela sai dos totais de caixa, mas permanece no histórico.",
      )
    ) {
      return;
    }
    setBusy(`cancel-${chargeId}`);
    const res = await cancelClientChargeAction(clientId, chargeId);
    setBusy(null);
    if (!res.ok) setError(res.error);
    else router.refresh();
  }

  async function onUndoPayment(chargeId: string) {
    if (
      !globalThis.confirm(
        "Desfazer o recebimento registrado nesta cobrança?",
      )
    ) {
      return;
    }
    setBusy(`undo-${chargeId}`);
    const res = await undoClientChargePaymentAction(clientId, chargeId);
    setBusy(null);
    if (!res.ok) setError(res.error);
    else router.refresh();
  }

  return (
    <section className="mb-9" data-testid="client-charges-section">
      <h2 className="font-display text-lg text-ink font-semibold mb-4">Cobranças</h2>
      <p className="text-sm text-mute mb-4">
        Caixa previsto/recebido a partir dos contratos (sem gateway nesta fase).
      </p>
      {error && (
        <p className="text-sm text-critical mb-3" role="alert">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6">
        <MetricCard label="A receber no mês" value={summary.toReceiveThisMonth} />
        <MetricCard label="Recebido no mês" value={summary.receivedThisMonth} />
        <MetricCard
          label="Em atraso"
          value={summary.overdueTotal}
          critical={summary.overdueTotal > 0}
        />
      </div>

      <p className="text-xs text-mute mb-4">
        MRR cadastrado (operações):{" "}
        <span className="font-mono text-ink">
          <FinancialValue kind="currency" value={registeredMrr} />
        </span>
        {" · "}
        Contratos vigentes (mensal):{" "}
        <span className="font-mono text-ink">
          <FinancialValue kind="currency" value={contractsMrr} />
        </span>
      </p>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button
          variant="ghost"
          type="button"
          disabled={busy !== null}
          onClick={() => {
            setShowCreate((v) => {
              const next = !v;
              setCreateAmount(null);
              return next;
            });
          }}
        >
          {showCreate ? "Fechar lançamento avulso" : "Lançar cobrança avulsa"}
        </Button>
      </div>
      {showCreate && (
        <form
          {...financialPrivacySubmitLockFormProps()}
          className="mb-6 grid gap-3 max-w-lg border border-line rounded p-4 bg-cream-paper"
          onSubmit={(e) => {
            if (!interceptFinancialPrivacyFormSubmit(e)) return;
            e.preventDefault();
            const form = e.currentTarget;
            runFinancialPrivacySubmitWithPendingClear(form, async () => {
              setError(null);
              setBusy("create");
              const res = await createClientChargeAction(
                clientId,
                new FormData(form),
              );
              setBusy(null);
              if (!res.ok) setError(res.error);
              else {
                setShowCreate(false);
                setCreateAmount(null);
                router.refresh();
              }
            });
          }}
        >
          <label className="text-xs text-mute">
            Tipo
            <select
              name="charge_type"
              required
              className={fieldCn}
              defaultValue="avulsa"
            >
              <option value="avulsa">Avulsa</option>
              <option value="mensalidade">Mensalidade</option>
              <option value="implantacao">Implantação</option>
            </select>
          </label>
          <label className="text-xs text-mute">
            Competência
            <input name="competence" type="date" required className={fieldCn} />
          </label>
          <label className="text-xs text-mute">
            Vencimento
            <input name="due_date" type="date" required className={fieldCn} />
          </label>
          <label className="text-xs text-mute">
            Valor (R$)
            <FinancialPrivacyMoneyInput
              name="amount"
              required
              numericValue={createAmount}
              onNumericValueChange={setCreateAmount}
              disabled={busy === "create"}
              className={fieldCn}
            />
          </label>
          <label className="text-xs text-mute">
            Observações
            <textarea name="notes" rows={2} className={fieldCn} />
          </label>
          <Button type="submit" disabled={busy === "create"}>
            {busy === "create" ? "Salvando…" : "Criar cobrança"}
          </Button>
        </form>
      )}

      {vigenteContracts.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-4">
          {vigenteContracts.map((c) => (
            <Button
              key={c.id}
              variant="ghost"
              disabled={busy !== null}
              onClick={() => void onGenerate(c.id)}
            >
              {busy === `gen-${c.id}` ? "Gerando…" : `Gerar previstas · ${c.label}`}
            </Button>
          ))}
        </div>
      )}

      {charges.length === 0 ? (
        <p className="text-sm text-mute">Nenhuma cobrança registrada.</p>
      ) : (
        <div className="space-y-4" data-testid="client-charges-grouped">
          {chargeGroups.open.length === 0 ? (
            <p className="text-sm text-mute" data-testid="client-charges-open-empty">
              Nenhuma cobrança em aberto.
            </p>
          ) : (
            <div className="border border-line rounded bg-card overflow-hidden">
            <ChargeList
              charges={chargeGroups.open}
              clientId={clientId}
              busy={busy}
              payFormChargeId={payFormChargeId}
              partners={partners}
              disbursements={disbursements}
              onDelete={(id) => void onDelete(id)}
              onCancel={(id) => void onCancel(id)}
              onUndoPayment={(id) => void onUndoPayment(id)}
              onMarkPaid={(id, form) => void onMarkPaid(id, form)}
              onOpenPayForm={(id) => setPayFormChargeId(id)}
              onClosePayForm={() => setPayFormChargeId(null)}
            />
            </div>
          )}

          {chargeGroups.paid.length > 0 && (
            <ChargesCollapsible
              title={`Pagas (${chargeGroups.paid.length})`}
              testId="client-charges-paid"
            >
              <ChargeList
                charges={chargeGroups.paid}
                clientId={clientId}
                busy={busy}
                payFormChargeId={payFormChargeId}
                partners={partners}
                disbursements={disbursements}
                onDelete={(id) => void onDelete(id)}
                onCancel={(id) => void onCancel(id)}
                onUndoPayment={(id) => void onUndoPayment(id)}
                onMarkPaid={(id, form) => void onMarkPaid(id, form)}
                onOpenPayForm={(id) => setPayFormChargeId(id)}
                onClosePayForm={() => setPayFormChargeId(null)}
              />
            </ChargesCollapsible>
          )}

          {chargeGroups.canceled.length > 0 && (
            <ChargesCollapsible
              title={`Canceladas (${chargeGroups.canceled.length})`}
              testId="client-charges-canceled"
            >
              <ChargeList
                charges={chargeGroups.canceled}
                clientId={clientId}
                busy={busy}
                payFormChargeId={payFormChargeId}
                partners={partners}
                disbursements={disbursements}
                onDelete={(id) => void onDelete(id)}
                onCancel={(id) => void onCancel(id)}
                onUndoPayment={(id) => void onUndoPayment(id)}
                onMarkPaid={(id, form) => void onMarkPaid(id, form)}
                onOpenPayForm={(id) => setPayFormChargeId(id)}
                onClosePayForm={() => setPayFormChargeId(null)}
              />
            </ChargesCollapsible>
          )}

          {chargeGroups.other.length > 0 && (
            <ChargesCollapsible
              title={`Outras (${chargeGroups.other.length})`}
              testId="client-charges-other"
            >
              <ChargeList
                charges={chargeGroups.other}
                clientId={clientId}
                busy={busy}
                payFormChargeId={payFormChargeId}
                partners={partners}
                disbursements={disbursements}
                onDelete={(id) => void onDelete(id)}
                onCancel={(id) => void onCancel(id)}
                onUndoPayment={(id) => void onUndoPayment(id)}
                onMarkPaid={(id, form) => void onMarkPaid(id, form)}
                onOpenPayForm={(id) => setPayFormChargeId(id)}
                onClosePayForm={() => setPayFormChargeId(null)}
              />
            </ChargesCollapsible>
          )}
        </div>
      )}
    </section>
  );
}

function ChargesCollapsible({
  title,
  testId,
  children,
}: {
  title: string;
  testId: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <details
      className="border border-line rounded bg-card overflow-hidden"
      data-testid={testId}
    >
      <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-ink bg-cream-paper/50 select-none">
        {title}
      </summary>
      <div className="border-t border-line">{children}</div>
    </details>
  );
}

function ChargeList({
  charges,
  clientId,
  busy,
  payFormChargeId,
  partners,
  disbursements,
  onDelete,
  onCancel,
  onUndoPayment,
  onMarkPaid,
  onOpenPayForm,
  onClosePayForm,
}: {
  charges: ClientChargeRow[];
  clientId: string;
  busy: string | null;
  payFormChargeId: string | null;
  partners: Pick<ReferralPartnerRow, "id" | "name">[];
  disbursements: ClientChargeDisbursementRow[];
  onDelete: (id: string) => void;
  onCancel: (id: string) => void;
  onUndoPayment: (id: string) => void;
  onMarkPaid: (id: string, form: HTMLFormElement) => void;
  onOpenPayForm: (id: string) => void;
  onClosePayForm: () => void;
}): React.JSX.Element {
  return (
    <ul className="divide-y divide-line">
      {charges.map((c) => (
        <ClientChargeRowItem
          key={c.id}
          charge={c}
          clientId={clientId}
          busy={busy}
          payFormOpen={payFormChargeId === c.id}
          partners={partners}
          disbursements={disbursements}
          onDelete={() => onDelete(c.id)}
          onCancel={() => onCancel(c.id)}
          onUndoPayment={() => onUndoPayment(c.id)}
          onMarkPaid={(form) => onMarkPaid(c.id, form)}
          onOpenPayForm={() => onOpenPayForm(c.id)}
          onClosePayForm={onClosePayForm}
        />
      ))}
    </ul>
  );
}

function ClientChargeRowItem({
  charge: c,
  clientId,
  busy,
  payFormOpen,
  partners,
  disbursements,
  onDelete,
  onCancel,
  onUndoPayment,
  onMarkPaid,
  onOpenPayForm,
  onClosePayForm,
}: {
  charge: ClientChargeRow;
  clientId: string;
  busy: string | null;
  payFormOpen: boolean;
  partners: Pick<ReferralPartnerRow, "id" | "name">[];
  disbursements: ClientChargeDisbursementRow[];
  onDelete: () => void;
  onCancel: () => void;
  onUndoPayment: () => void;
  onMarkPaid: (form: HTMLFormElement) => void;
  onOpenPayForm: () => void;
  onClosePayForm: () => void;
}): React.JSX.Element {
  const [paidAmount, setPaidAmount] = useState<number | null>(c.openAmount);
  useEffect(() => {
    if (payFormOpen) setPaidAmount(c.openAmount);
  }, [payFormOpen, c.openAmount]);
  const canDelete = canHardDeleteClientCharge(c);
  const canUndo = canUndoClientChargePayment(c);
  const hasPay = chargeHasPaymentRecorded(c);
  const showDiscount = chargeShowsDiscountBreakdown(c);
  const showCompetence = competenceDiffersFromDueMonth(c.competence, c.dueDate);
  const canMarkPaid =
    c.effectiveStatus !== "paga" && c.effectiveStatus !== "cancelada";

  return (
    <li className="px-4 py-3 space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium text-ink">
            {TYPE_LABEL[c.chargeType]}{" "}
            {showDiscount ? (
              <span className="text-mute font-normal">
                bruto <FinancialValue kind="currency" value={c.amount} />
              </span>
            ) : (
              <span className="font-normal"><FinancialValue kind="currency" value={c.netDue} /></span>
            )}
          </p>
          {showDiscount && (
            <p className="text-xs text-mute">
              Desconto{" "}
              {c.discountKind === "percent" && c.discountInput !== null ? (
                <FinancialValue
                  kind="percent"
                  value={c.discountInput}
                  maximumFractionDigits={2}
                />
              ) : (
                <FinancialValue kind="currency" value={c.discountAmount} />
              )}{" "}
              → líquido <FinancialValue kind="currency" value={c.netDue} />
            </p>
          )}
          <p className="font-mono text-[10px] text-mute">
            Venc. {formatDateBR(c.dueDate)}
            {showCompetence && (
              <>
                {" "}
                · competência {formatDateBR(c.competence)}
              </>
            )}
          </p>
          {c.notes && <p className="text-sm text-ink-soft mt-1">{c.notes}</p>}
        </div>
        <Pill variant={statusVariant(c.effectiveStatus)}>
          {clientChargeStatusLabel(c.effectiveStatus)}
        </Pill>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <RowEditLink
          href={`/clients/${clientId}/cobrancas/${c.id}/edit`}
          data-testid={`client-charge-edit-${c.id}`}
        />
        {canDelete && (
          <RowDeleteButton
            label={TYPE_LABEL[c.chargeType]}
            actionLabel="Apagar"
            confirmMessage="Apagar esta cobrança? Esta ação não pode ser desfeita."
            busy={busy === `del-${c.id}`}
            disabled={busy !== null && busy !== `del-${c.id}`}
            onClick={onDelete}
          />
        )}
        {hasPay && !canDelete && c.effectiveStatus !== "cancelada" && (
          <button
            type="button"
            className="text-mute hover:underline min-h-[44px] px-1"
            disabled={busy !== null}
            onClick={onCancel}
          >
            Cancelar
          </button>
        )}
        {canUndo && (
          <button
            type="button"
            className="text-oak hover:underline min-h-[44px] px-1"
            disabled={busy !== null}
            onClick={onUndoPayment}
          >
            Desfazer recebimento
          </button>
        )}
        {canMarkPaid && !payFormOpen && (
          <Button
            type="button"
            variant="sage"
            className="min-h-[44px]"
            disabled={busy !== null}
            onClick={onOpenPayForm}
          >
            Marcar paga
          </Button>
        )}
      </div>

      {canMarkPaid && payFormOpen && (
        <form
          {...financialPrivacySubmitLockFormProps()}
          className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end border border-line rounded p-3 bg-cream-paper/60"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            runFinancialPrivacySubmitWithPendingClear(form, () =>
              onMarkPaid(form),
            );
          }}
        >
          <label className="text-xs text-mute">
            Data pagamento
            <input
              type="date"
              name="paid_at"
              required
              defaultValue={calendarDateLocalToday()}
              className={fieldCn}
            />
          </label>
          <label className="text-xs text-mute">
            Valor pago (R$)
            <FinancialPrivacyMoneyInput
              name="paid_amount"
              required
              numericValue={paidAmount}
              onNumericValueChange={setPaidAmount}
              disabled={busy !== null}
              className={fieldCn}
            />
          </label>
          <label className="text-xs text-mute">
            Forma
            <input
              name="payment_method"
              placeholder="Pix, boleto…"
              className={fieldCn}
            />
          </label>
          <div className="flex flex-wrap gap-2 sm:flex-col sm:items-stretch">
            <Button
              type="submit"
              variant="sage"
              disabled={busy !== null}
              className="min-h-[44px]"
            >
              {busy === `pay-${c.id}` ? "Salvando…" : "Confirmar pagamento"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={busy !== null}
              className="min-h-[44px]"
              onClick={onClosePayForm}
            >
              Fechar
            </Button>
          </div>
        </form>
      )}

      {c.paidAmount !== null && c.paidAmount > 0 && (
        <p className="text-xs text-mute">
          Pago <FinancialValue kind="currency" value={c.paidAmount} />
          {c.paidAt ? ` em ${formatDateBR(c.paidAt)}` : ""}
          {c.paymentMethod ? ` · ${c.paymentMethod}` : ""}
        </p>
      )}
      <ClientChargeDisbursementsPanel
        clientId={clientId}
        chargeId={c.id}
        chargeHasPayment={hasPay}
        partners={partners}
        disbursements={disbursements}
      />
    </li>
  );
}

function MetricCard({
  label,
  value,
  critical,
}: {
  label: string;
  value: number;
  critical?: boolean;
}): React.JSX.Element {

  return (
    <span className="bg-card border border-line rounded p-4 block">
      <p className="font-mono text-[10px] uppercase text-mute">{label}</p>
      <p
        className={`font-display text-2xl font-semibold ${critical ? "text-critical" : "text-ink"}`}
      >
        <FinancialValue kind="currency" value={value} />
      </p>
    </span>
  );
}