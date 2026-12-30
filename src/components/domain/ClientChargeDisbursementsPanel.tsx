"use client";

import { FinancialPrivacyMoneyInput } from "@/components/financial-privacy/FinancialPrivacyMoneyInput";
import { FinancialValue } from "@/components/financial-privacy/FinancialValue";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  createClientChargeDisbursementAction,
  deleteClientChargeDisbursementAction,
  markClientChargeDisbursementPaidAction,
  undoClientChargeDisbursementPaidAction,
} from "@/lib/actions/client-charge-disbursements";
import type { ClientChargeDisbursementRow } from "@/lib/db/queries/client-charge-disbursements";
import type { ReferralPartnerRow } from "@/lib/db/queries/referral-partners";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { calendarDateLocalToday } from "@/lib/utils/calendar-date";
import { formatDateBR } from "@/lib/utils/date";
import {
  financialPrivacySubmitLockFormProps,
  runFinancialPrivacySubmitWithPendingClear,
} from "@/lib/financial-privacy/form-submit";

type Props = {
  clientId: string;
  chargeId: string;
  chargeHasPayment: boolean;
  partners: Pick<ReferralPartnerRow, "id" | "name">[];
  disbursements: ClientChargeDisbursementRow[];
};

const inputCn =
  "mt-1 w-full rounded border border-line bg-cream-paper px-2 py-1.5 text-sm block";

export function ClientChargeDisbursementsPanel({
  clientId,
  chargeId,
  chargeHasPayment,
  partners,
  disbursements,
}: Props): React.JSX.Element {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<"comissao" | "outros">("comissao");
  const [partnerId, setPartnerId] = useState("");
  const [addAmount, setAddAmount] = useState<number | null>(null);
  const rows = useMemo(
    () => disbursements.filter((d) => d.clientChargeId === chargeId),
    [disbursements, chargeId],
  );
  const [panelOpen, setPanelOpen] = useState(() => rows.length > 0);
  const summarySuffix =
    rows.length > 0 ? ` (${rows.length})` : chargeHasPayment ? "" : " — após pagamento";

  async function onAdd(form: HTMLFormElement) {
    setError(null);
    setBusy("add");
    const fd = new FormData(form);
    fd.set("client_charge_id", chargeId);
    fd.set("client_id", clientId);
    fd.set("category", category);
    if (category === "comissao" && partnerId) {
      fd.set("referral_partner_id", partnerId);
    }
    const res = await createClientChargeDisbursementAction(fd);
    setBusy(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setAddAmount(null);
    router.refresh();
  }

  async function onMarkPaid(disbursementId: string, form: HTMLFormElement) {
    setError(null);
    setBusy(`pay-${disbursementId}`);
    const fd = new FormData(form);
    fd.set("disbursement_id", disbursementId);
    const res = await markClientChargeDisbursementPaidAction(clientId, fd);
    setBusy(null);
    if (!res.ok) setError(res.error);
    else router.refresh();
  }

  return (
    <details
      className="rounded border border-line bg-cream-paper/40 text-sm"
      open={panelOpen}
      onToggle={(e) => {
        setPanelOpen(e.currentTarget.open);
      }}
    >
      <summary className="cursor-pointer px-3 py-2 font-mono text-[10px] uppercase text-mute tracking-wide select-none">
        <span className="inline-flex items-center gap-1">
          Despesas do recebimento
          <span className="font-normal normal-case tracking-normal text-mute">
            {summarySuffix}
          </span>
        </span>
      </summary>
      <div className="border-t border-line px-3 pb-3 pt-2 space-y-3">
        {!chargeHasPayment ? (
          <p className="text-xs text-mute">
            Despesas do recebimento ficam disponíveis depois de registrar o pagamento da
            cobrança.
          </p>
        ) : (
          <>
            {error && (
              <p className="text-sm text-critical" role="alert">
                {error}
              </p>
            )}
            {rows.length > 0 && (
              <ul className="space-y-2">
                {rows.map((d) => (
                  <li
                    key={d.id}
                    className="flex flex-col gap-2 border-b border-line pb-2 last:border-0"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm text-ink">
                          {d.category === "comissao" ? "Comissão" : "Outros"}
                          {d.partnerName ? ` · ${d.partnerName}` : ""}
                          {" — "}
                          <span className="font-medium"><FinancialValue kind="currency" value={d.amount} /></span>
                        </p>
                        {d.description && (
                          <p className="text-xs text-mute">{d.description}</p>
                        )}
                      </div>
                      <Pill variant={d.paidAt ? "sage" : "warning"}>
                        {d.paidAt ? `Pago ${formatDateBR(d.paidAt)}` : "A pagar ao parceiro"}
                      </Pill>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {!d.paidAt && (
                        <form
                          className="flex flex-wrap items-end gap-2"
                          onSubmit={(ev) => {
                            ev.preventDefault();
                            void onMarkPaid(d.id, ev.currentTarget);
                          }}
                        >
                          <label className="text-xs text-mute">
                            {d.referralPartnerId ? "Pago ao parceiro em" : "Pago em"}
                            <input
                              type="date"
                              name="paid_at"
                              required
                              defaultValue={calendarDateLocalToday()}
                              className={inputCn}
                            />
                          </label>
                          <Button
                            type="submit"
                            variant="ghost"
                            disabled={busy !== null}
                            className="text-xs min-h-[36px]"
                          >
                            Marcar pago
                          </Button>
                        </form>
                      )}
                      {d.paidAt && (
                        <button
                          type="button"
                          className="text-xs text-oak hover:underline"
                          disabled={busy !== null}
                          onClick={() => {
                            setBusy(`undo-${d.id}`);
                            void undoClientChargeDisbursementPaidAction(clientId, d.id).then(
                              (res) => {
                                setBusy(null);
                                if (!res.ok) setError(res.error);
                                else router.refresh();
                              },
                            );
                          }}
                        >
                          Desfazer pagamento ao parceiro
                        </button>
                      )}
                      {!d.paidAt && (
                        <button
                          type="button"
                          className="text-xs text-mute hover:underline"
                          disabled={busy !== null}
                          onClick={() => {
                            if (
                              !globalThis.confirm("Apagar esta despesa do recebimento?")
                            ) {
                              return;
                            }
                            setBusy(`del-${d.id}`);
                            void deleteClientChargeDisbursementAction(clientId, d.id).then(
                              (res) => {
                                setBusy(null);
                                if (!res.ok) setError(res.error);
                                else router.refresh();
                              },
                            );
                          }}
                        >
                          Apagar
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <form
              {...financialPrivacySubmitLockFormProps()}
              className="grid sm:grid-cols-4 gap-2 items-end"
              onSubmit={(e) => {
                e.preventDefault();
                runFinancialPrivacySubmitWithPendingClear(e.currentTarget, () =>
                  onAdd(e.currentTarget),
                );
              }}
            >
              <label className="text-xs text-mute">
                Categoria
                <select
                  name="category"
                  className={inputCn}
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as "comissao" | "outros")
                  }
                >
                  <option value="comissao">Comissão</option>
                  <option value="outros">Outros</option>
                </select>
              </label>
              {category === "comissao" && (
                <label className="text-xs text-mute">
                  Parceiro (opcional)
                  <select
                    className={inputCn}
                    value={partnerId}
                    onChange={(e) => setPartnerId(e.target.value)}
                  >
                    <option value="">Sem parceiro</option>
                    {partners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="text-xs text-mute">
                Valor (R$)
                <FinancialPrivacyMoneyInput
                  name="amount"
                  required
                  numericValue={addAmount}
                  onNumericValueChange={setAddAmount}
                  disabled={busy !== null}
                  className={inputCn}
                />
              </label>
              <label className="text-xs text-mute sm:col-span-2">
                Descrição
                <input name="description" className={inputCn} placeholder="Opcional" />
              </label>
              <Button
                type="submit"
                variant="sage"
                disabled={busy !== null}
                className="min-h-[40px]"
              >
                {busy === "add" ? "Salvando…" : "Lançar despesa"}
              </Button>
            </form>
          </>
        )}
      </div>
    </details>
  );
}