"use client";

import { FinancialPrivacyMoneyInput } from "@/components/financial-privacy/FinancialPrivacyMoneyInput";
import { FinancialValue } from "@/components/financial-privacy/FinancialValue";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  createAccountPayableAction,
  deleteAccountPayableAction,
  generateMonthlyPayablesAction,
  markAccountPayablePaidAction,
  undoAccountPayablePaymentAction,
  updateAccountPayableAction,
} from "@/lib/actions/accounts-payable";
import type { AccountPayableRow } from "@/lib/db/queries/accounts-payable";
import { formatDateBR } from "@/lib/utils/date";
import { Button } from "@/components/ui/Button";
import {
  financialPrivacySubmitLockFormProps,
  runFinancialPrivacySubmitWithPendingClear,
} from "@/lib/financial-privacy/form-submit";
import { Pill } from "@/components/ui/Pill";

const CATEGORY_LABEL: Record<AccountPayableRow["category"], string> = {
  ferramentas: "Ferramentas",
  servicos: "Serviços",
  time: "Time",
  impostos: "Impostos",
  outros: "Outros",
};

const KIND_LABEL: Record<AccountPayableRow["kind"], string> = {
  operation_cost: "Custo de operação",
  tool_subscription: "Assinatura / ferramenta",
  contractor: "Prestador",
  tax_das: "Guia DAS",
  other: "Outro",
};

const STATUS_LABEL: Record<AccountPayableRow["status"], string> = {
  prevista: "Prevista",
  paga: "Paga",
  cancelada: "Cancelada",
};

type Props = {
  rows: AccountPayableRow[];
  defaultCompetenceYm: string;
};

export function AdminAccountsPayablePanel({
  rows,
  defaultCompetenceYm,
}: Props): React.JSX.Element {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [competenceYm, setCompetenceYm] = useState(defaultCompetenceYm);
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [createAmount, setCreateAmount] = useState<number | null>(null);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (competenceYm && !r.competenceMonth.startsWith(competenceYm)) {
        return false;
      }
      if (statusFilter && r.status !== statusFilter) return false;
      if (categoryFilter && r.category !== categoryFilter) return false;
      return true;
    });
  }, [rows, competenceYm, statusFilter, categoryFilter]);

  async function run(
    key: string,
    fn: () => Promise<{ ok: boolean; error?: string }>,
  ) {
    setError(null);
    setBusy(key);
    const res = await fn();
    setBusy(null);
    if (!res.ok) setError(res.error ?? "Falha na operação.");
    else router.refresh();
  }

  return (
    <section className="space-y-4" data-testid="accounts-payable-panel">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm grid gap-1">
          Competência
          <input
            type="month"
            className="rounded border border-line bg-cream-paper px-3 py-2 text-sm"
            value={competenceYm}
            onChange={(e) => setCompetenceYm(e.target.value)}
          />
        </label>
        <label className="text-sm grid gap-1">
          Status
          <select
            className="rounded border border-line bg-cream-paper px-3 py-2 text-sm"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">Todos</option>
            <option value="prevista">Prevista</option>
            <option value="paga">Paga</option>
            <option value="cancelada">Cancelada</option>
          </select>
        </label>
        <label className="text-sm grid gap-1">
          Categoria
          <select
            className="rounded border border-line bg-cream-paper px-3 py-2 text-sm"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="">Todas</option>
            {Object.entries(CATEGORY_LABEL).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <Button
          type="button"
          disabled={!!busy}
          onClick={() => {
            const fd = new FormData();
            fd.set("competence_month", `${competenceYm}-01`);
            fd.set("include_das", "true");
            void run("generate", () => generateMonthlyPayablesAction(fd));
          }}
        >
          {busy === "generate" ? "Gerando…" : "Gerar lançamentos do mês"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setShowCreate((v) => {
              const next = !v;
              if (!next) setCreateAmount(null);
              return next;
            });
          }}
        >
          {showCreate ? "Fechar formulário" : "Lançamento avulso"}
        </Button>
      </div>

      {error && (
        <p className="text-sm text-critical" role="alert">
          {error}
        </p>
      )}

      {showCreate && (
        <form
          {...financialPrivacySubmitLockFormProps()}
          className="bg-card border border-line rounded p-4 grid gap-3 max-w-lg"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            runFinancialPrivacySubmitWithPendingClear(form, async () => {
              const fd = new FormData(form);
              await run("create", async () => {
                const res = await createAccountPayableAction(fd);
                if (res.ok) {
                  setCreateAmount(null);
                  setShowCreate(false);
                }
                return res;
              });
            });
          }}
        >
          <h3 className="font-display font-semibold text-ink">Novo lançamento</h3>
          <input
            name="description"
            required
            placeholder="Descrição"
            className="rounded border border-line px-3 py-2 text-sm"
          />
          <select
            name="category"
            required
            className="rounded border border-line px-3 py-2 text-sm"
            defaultValue="servicos"
          >
            {Object.entries(CATEGORY_LABEL).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <select
            name="kind"
            className="rounded border border-line px-3 py-2 text-sm"
            defaultValue="other"
          >
            {Object.entries(KIND_LABEL).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <input
            name="competence_month"
            type="month"
            required
            defaultValue={competenceYm}
            className="rounded border border-line px-3 py-2 text-sm"
          />
          <input
            name="due_date"
            type="date"
            required
            className="rounded border border-line px-3 py-2 text-sm"
          />
          <FinancialPrivacyMoneyInput
            name="amount"
            required
            numericValue={createAmount}
            onNumericValueChange={setCreateAmount}
            disabled={!!busy}
            placeholder="Valor (R$)"
            className="rounded border border-line px-3 py-2 text-sm w-full"
          />
          <textarea
            name="notes"
            rows={2}
            placeholder="Notas"
            className="rounded border border-line px-3 py-2 text-sm"
          />
          <Button type="submit" disabled={!!busy}>
            Criar
          </Button>
        </form>
      )}

      <div className="overflow-x-auto border border-line rounded">
        <table className="w-full text-sm">
          <thead className="bg-cream-paper text-left text-mute">
            <tr>
              <th className="p-2">Descrição</th>
              <th className="p-2">Competência</th>
              <th className="p-2">Vencimento</th>
              <th className="p-2">Valor</th>
              <th className="p-2">Status</th>
              <th className="p-2">Ações</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id} className="border-t border-line">
                <td className="p-2">
                  <span className="font-medium text-ink">{r.description}</span>
                  <span className="block text-xs text-mute">
                    {CATEGORY_LABEL[r.category]} · {KIND_LABEL[r.kind]}
                    {r.operationName ? ` · ${r.operationName}` : ""}
                  </span>
                </td>
                <td className="p-2">{formatDateBR(r.competenceMonth)}</td>
                <td className="p-2">{formatDateBR(r.dueDate)}</td>
                <td className="p-2"><FinancialValue kind="currency" value={r.amount} /></td>
                <td className="p-2">
                  <Pill
                    variant={
                      r.status === "paga"
                        ? "ok"
                        : r.status === "cancelada"
                          ? "neutral"
                          : "warning"
                    }
                  >
                    {STATUS_LABEL[r.status]}
                  </Pill>
                </td>
                <td className="p-2 flex flex-wrap gap-1">
                  {r.status === "prevista" && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        disabled={!!busy}
                        onClick={() => {
                          const paidAt = new Date().toISOString().slice(0, 10);
                          const fd = new FormData();
                          fd.set("paid_at", paidAt);
                          fd.set("paid_amount", String(r.amount));
                          void run(`pay-${r.id}`, () =>
                            markAccountPayablePaidAction(r.id, fd),
                          );
                        }}
                      >
                        Baixar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={!!busy}
                        onClick={() => {
                          const fd = new FormData();
                          fd.set("status", "cancelada");
                          void run(`cancel-${r.id}`, () =>
                            updateAccountPayableAction(r.id, fd),
                          );
                        }}
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={!!busy}
                        onClick={() =>
                          void run(`del-${r.id}`, () =>
                            deleteAccountPayableAction(r.id),
                          )
                        }
                      >
                        Excluir
                      </Button>
                    </>
                  )}
                  {r.status === "paga" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={!!busy}
                      onClick={() =>
                        void run(`undo-${r.id}`, () =>
                          undoAccountPayablePaymentAction(r.id),
                        )
                      }
                    >
                      Desfazer baixa
                    </Button>
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="p-4 text-center text-mute">
                  Nenhum lançamento neste filtro.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}