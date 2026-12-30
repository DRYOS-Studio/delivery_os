"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { VoidCostButton } from "@/components/domain/VoidCostButton";
import { RowEditLink } from "@/components/domain/RowEditLink";
import type {
  OperationCostRow,
  OperationMonthlyCostsSnapshot,
} from "@/lib/db/queries/operation-costs";
import {
  operationCostCategoryLabel,
  type OperationCostCategory,
} from "@/lib/utils/operation-cost-category";
import { formatDateBR } from "@/lib/utils/date";
import { getInitials } from "@/lib/utils/initials";
import { isCommissionPercentCost } from "@/lib/utils/operation-cost-amount";
import { operationCostEditPath } from "@/lib/utils/operation-cost-routes";
import { FinancialValue } from "@/components/financial-privacy/FinancialValue";
import { computeMargin, type MarginResult } from "@/lib/utils/margin";

type Props = {
  operationId: string;
  snapshot: OperationMonthlyCostsSnapshot;
  monthlyRecurringRevenue: number | null;
};

function CostRow({
  operationId,
  c,
  idx,
  totalRows,
  upcoming,
}: {
  operationId: string;
  c: OperationCostRow;
  idx: number;
  totalRows: number;
  upcoming: boolean;
}) {
  return (
    <li
      key={c.id}
      className={`flex flex-col gap-2 px-4 py-3 md:grid md:grid-cols-12 md:gap-3 md:items-center ${
        idx !== totalRows - 1 ? "border-b border-line" : ""
      } ${upcoming ? "bg-cream/20" : ""}`}
    >
      <div className="md:col-span-3 font-medium text-ink min-w-0 truncate flex flex-wrap items-center gap-2">
        {c.label}
        {upcoming && (
          <Pill variant="oak">
            Começa em {formatDateBR(c.startedAt)}
          </Pill>
        )}
      </div>
      <div className="md:col-span-2">
        <Pill variant="neutral">
          {operationCostCategoryLabel(c.category)}
        </Pill>
        {upcoming && (
          <p className="font-mono text-[9px] text-mute mt-1 uppercase tracking-wide">
            Ainda não vigente
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 md:contents">
        <div className="md:col-span-2 font-mono text-sm text-ink">
          {isCommissionPercentCost({
            category: c.category,
            amount: c.amount,
            commissionPercent: c.commissionPercent,
          }) ? (
            <span>
              <FinancialValue
                kind="percent"
                value={c.commissionPercent ?? null}
                maximumFractionDigits={3}
              />{" "}
              <span className="text-mute">
                (<FinancialValue kind="currency" value={c.monthlyAmount} />)
              </span>
            </span>
          ) : (
            <FinancialValue kind="currency" value={c.monthlyAmount} />
          )}
        </div>
        <div className="md:col-span-2">
          <Pill variant={c.recurrence === "mensal" ? "sage" : "oak"}>
            {c.recurrence === "mensal" ? "Mensal" : "Única"}
          </Pill>
        </div>
        <div className="md:col-span-1 font-mono text-[10px] text-mute min-w-0">
          {formatDateBR(c.startedAt)}
          {c.endedAt ? ` → ${formatDateBR(c.endedAt)}` : ""}
        </div>
      </div>
      <div className="md:col-span-2 flex flex-wrap items-center justify-end gap-2">
        <RowEditLink
          href={operationCostEditPath(operationId, c.id)}
          data-testid={`operation-cost-edit-${c.id}`}
        />
        <VoidCostButton costId={c.id} label={c.label} variant="row" />
      </div>
    </li>
  );
}

export function CostsTabClient({
  operationId,
  snapshot,
  monthlyRecurringRevenue,
}: Props) {
  const {
    adHocMonthly,
    categorySubtotals,
    adHocOnceTotal,
    adHocItems,
    upcomingCosts,
    projectedBreakdown,
    projectedFromDate,
    allocations,
    allocationsTotal,
    taxRatePct,
    taxMonthlyAmount,
    totalMonthly,
  } = snapshot;

  const monthlyItems = adHocItems.filter((c) => c.recurrence === "mensal");
  const allListed = [...adHocItems, ...upcomingCosts];
  const projectedMargin: MarginResult | null = projectedBreakdown
    ? computeMargin(monthlyRecurringRevenue, projectedBreakdown.totalMonthly)
    : null;

  return (
    <div className="space-y-9">
      <section className="bg-card border border-line rounded p-5">
        <div className="flex items-baseline justify-between mb-2">
          <h2 className="font-display text-lg text-ink font-semibold">
            Total mensal (vigente hoje)
          </h2>
          <p className="font-display text-3xl font-semibold text-ink">
            <FinancialValue kind="currency" value={totalMonthly} />
          </p>
        </div>
        <p className="font-mono text-[10px] uppercase tracking-wide text-mute">
          Custos mensais <FinancialValue kind="currency" value={adHocMonthly} /> · Alocações{" "}
          <FinancialValue kind="currency" value={allocationsTotal} />
          {taxMonthlyAmount > 0 ? (
            <>
              {" "}
              · Impostos <FinancialValue kind="currency" value={taxMonthlyAmount} />
              {taxRatePct !== null ? (
                <>
                  {" "}
                  (
                  <FinancialValue
                    kind="percent"
                    value={taxRatePct}
                    maximumFractionDigits={2}
                  />
                  )
                </>
              ) : null}
            </>
          ) : null}
        </p>
        {adHocOnceTotal > 0 && (
          <p className="font-mono text-[10px] uppercase tracking-wide text-mute mt-1">
            + Custos únicos no período: <FinancialValue kind="currency" value={adHocOnceTotal} /> (não
            entram no mensal)
          </p>
        )}
        {projectedBreakdown && projectedFromDate && (
          <div className="mt-4 pt-4 border-t border-line space-y-1">
            <p className="font-mono text-[10px] uppercase tracking-wide text-mute">
              Projeção a partir de {formatDateBR(projectedFromDate)}
            </p>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-body text-sm text-ink-soft">
                Total mensal projetado
              </span>
              <span className="font-display text-xl font-semibold text-ink">
                <FinancialValue kind="currency" value={projectedBreakdown.totalMonthly} />
              </span>
            </div>
            {projectedMargin && (
              <p className="font-body text-xs text-mute">
                Margem projetada:{" "}
                {projectedMargin.pct !== null ? (
                  <FinancialValue
                    kind="percent"
                    value={projectedMargin.pct}
                    maximumFractionDigits={1}
                  />
                ) : (
                  "—"
                )}{" "}
                (<FinancialValue kind="currency" value={projectedMargin.value} />)
              </p>
            )}
          </div>
        )}
      </section>

      <section>
        <div className="flex items-baseline justify-between mb-3">
          <h3 className="font-display text-base text-ink font-semibold">
            Impostos
          </h3>
          <Link
            href={`/operations/${operationId}/costs/tax`}
            className="text-oak hover:underline text-sm font-medium"
          >
            Editar alíquota →
          </Link>
        </div>
        <div className="bg-card border border-line rounded p-4 space-y-2">
          <div className="flex items-baseline justify-between gap-4">
            <p className="font-mono text-[10px] uppercase tracking-wide text-mute">
              Alíquota sobre o valor cobrado (MRR)
            </p>
            <p className="font-display text-xl font-semibold text-ink">
              {taxRatePct !== null && taxRatePct > 0 ? (
                <FinancialValue
                  kind="percent"
                  value={taxRatePct}
                  maximumFractionDigits={2}
                />
              ) : (
                "—"
              )}
            </p>
          </div>
          <div className="flex items-baseline justify-between gap-4">
            <p className="font-mono text-[10px] uppercase tracking-wide text-mute">
              Imposto mensal (calculado)
            </p>
            <p className="font-display text-2xl font-semibold text-ink">
              <FinancialValue kind="currency" value={taxMonthlyAmount} />
            </p>
          </div>
          <p className="font-body text-xs text-mute">
            Valor cobrado × alíquota. Entra no total mensal e reduz a margem como
            os demais custos. Deixe em branco ou 0 para não aplicar.
          </p>
        </div>
      </section>

      <section data-testid="operation-costs-section">
        <div className="flex items-center gap-2 mb-3">
          <h3 className="font-display text-base text-ink font-semibold">
            Custos
          </h3>
          <Pill variant="neutral">{allListed.length}</Pill>
          {upcomingCosts.length > 0 && (
            <Pill variant="oak">{upcomingCosts.length} futuro(s)</Pill>
          )}
          <div className="ml-auto">
            <Link href={`/operations/${operationId}/costs/new`}>
              <Button variant="sage" size="sm">
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                Novo custo
              </Button>
            </Link>
          </div>
        </div>
        {allListed.length === 0 ? (
          <div className="bg-card border border-line rounded p-7 text-center">
            <p className="font-body text-sm text-mute mb-4">
              Nenhum custo cadastrado.
            </p>
            <Link href={`/operations/${operationId}/costs/new`}>
              <Button variant="sage" size="sm">
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                Novo custo
              </Button>
            </Link>
          </div>
        ) : (
          <div className="bg-card border border-line rounded shadow-sm overflow-hidden">
            <ul>
              {adHocItems.map((c, idx) => (
                <CostRow
                  key={c.id}
                  operationId={operationId}
                  c={c}
                  idx={idx}
                  totalRows={allListed.length}
                  upcoming={false}
                />
              ))}
              {upcomingCosts.map((c, idx) => (
                <CostRow
                  key={c.id}
                  operationId={operationId}
                  c={c}
                  idx={adHocItems.length + idx}
                  totalRows={allListed.length}
                  upcoming
                />
              ))}
            </ul>
            {monthlyItems.length > 0 && (
              <div className="border-t border-line px-4 py-3 space-y-1 bg-cream/30">
                <p className="font-mono text-[10px] uppercase tracking-wide text-mute mb-2">
                  Subtotais (custos mensais vigentes)
                </p>
                {(
                  Object.entries(categorySubtotals) as Array<
                    [OperationCostCategory, number]
                  >
                ).map(([cat, val]) => (
                  <div
                    key={cat}
                    className="flex justify-between text-sm text-mute"
                  >
                    <span>{operationCostCategoryLabel(cat)}</span>
                    <span className="font-mono text-ink">
                      <FinancialValue kind="currency" value={val} />
                    </span>
                  </div>
                ))}
                <div className="flex justify-between font-semibold text-ink pt-2 border-t border-line">
                  <span>Total custos mensais</span>
                  <span className="font-display text-lg">
                    <FinancialValue kind="currency" value={adHocMonthly} />
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      <section>
        <div className="flex items-center gap-2 mb-3">
          <h3 className="font-display text-base text-ink font-semibold">
            Custos de Alocações
          </h3>
          <Pill variant="neutral">{allocations.length}</Pill>
        </div>
        <p className="font-mono text-[10px] uppercase tracking-wide text-mute mb-3">
          Calculado: capacidade × taxa horária × 160h/mês. Edite a taxa em
          /persons.
        </p>
        {allocations.length === 0 ? (
          <div className="bg-card border border-line rounded p-7 text-center">
            <p className="font-body text-sm text-mute">
              Nenhuma alocação ativa nesta Operação.
            </p>
          </div>
        ) : (
          <div className="bg-card border border-line rounded shadow-sm overflow-hidden">
            <ul>
              {allocations.map((a, idx) => (
                <li
                  key={a.allocationId}
                  className={`flex flex-col gap-2 px-4 py-3 md:grid md:grid-cols-12 md:gap-3 md:items-center ${
                    idx !== allocations.length - 1
                      ? "border-b border-line"
                      : ""
                  }`}
                >
                  <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                    <Avatar
                      size="sm"
                      initials={getInitials(a.personName)}
                      color="oak"
                      className="cursor-default"
                    />
                    <Link
                      href={`/persons/${a.personId}`}
                      className="text-ink hover:underline truncate"
                    >
                      {a.personName}
                    </Link>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 md:contents">
                    <div className="md:col-span-2 font-mono text-sm text-ink">
                      {a.fixedMonthlyCost !== null ? (
                        <span className="text-mute-soft">— valor fechado —</span>
                      ) : (
                        <>
                          {a.effectiveWeeklyHours.toFixed(1)}h/sem
                          {a.weeklyHours === null && (
                            <span
                              className="text-mute-soft ml-1"
                              title={`Derivado de ${a.capacityPct}% × contratadas`}
                            >
                              ({a.capacityPct}%)
                            </span>
                          )}
                        </>
                      )}
                    </div>
                    <div className="md:col-span-3 font-mono text-sm text-ink">
                      {a.fixedMonthlyCost !== null ? (
                        <span className="text-mute-soft">fechado</span>
                      ) : a.hourlyRate !== null ? (
                        <>
                          <FinancialValue kind="currency" value={a.hourlyRate} />
                          /h
                        </>
                      ) : (
                        <span className="text-mute-soft">— sem taxa —</span>
                      )}
                    </div>
                    <div className="md:col-span-3 font-mono text-sm text-ink md:text-right">
                      {a.fixedMonthlyCost !== null || a.hourlyRate !== null ? (
                        <FinancialValue kind="currency" value={a.monthlyCost} />
                      ) : (
                        <span className="text-mute-soft">—</span>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
