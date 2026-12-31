"use client";

import { useMemo, useState } from "react";
import { Pill } from "@/components/ui/Pill";
import { Button } from "@/components/ui/Button";
import { FinancialValue } from "@/components/financial-privacy/FinancialValue";
import { formatDateBR, formatDateShortBR } from "@/lib/utils/date";
import {
  attachRunningBalances,
  cashFlowKindDisplayLabel,
  findNegativeCashNadir,
  type CashFlowUpcomingEvent,
  type CashFlowUpcomingEventWithBalance,
} from "@/lib/utils/real-cash-flow";
import { cn } from "@/lib/utils/cn";

type FilterMode = "all" | "in" | "out";

const PAGE_SIZE = 10;

type Props = {
  asOf: string;
  startBalance: number;
  projected30dIn: number;
  projected30dOut: number;
  projected30dBalance: number;
  upcomingEvents: CashFlowUpcomingEvent[];
  /** Rótulo do fim da janela (ex.: 31/01); ausente usa projeção +30 dias. */
  projectionEndLabel?: string;
  /** Saldo no início da janela mensal (antes das entradas/saídas listadas). */
  monthStartBalance?: number;
};

function kindPillVariant(
  kind: CashFlowUpcomingEvent["kind"],
): "ok" | "warning" | "neutral" | "oak" {
  if (kind === "charge") return "ok";
  if (kind === "das") return "oak";
  if (kind === "commission") return "warning";
  return "neutral";
}

function filterEvents(
  rows: CashFlowUpcomingEventWithBalance[],
  mode: FilterMode,
): CashFlowUpcomingEventWithBalance[] {
  if (mode === "in") return rows.filter((r) => r.direction === "in");
  if (mode === "out") return rows.filter((r) => r.direction === "out");
  return rows;
}

export function AdminRealCashFlowProjection30d({
  asOf,
  startBalance,
  projected30dIn,
  projected30dOut,
  projected30dBalance,
  upcomingEvents,
  projectionEndLabel,
  monthStartBalance,
}: Props): React.JSX.Element {
  const [filter, setFilter] = useState<FilterMode>("all");
  const [expanded, setExpanded] = useState(false);

  const runningStart =
    monthStartBalance !== undefined ? monthStartBalance : startBalance;

  const rowsWithBalance = useMemo(
    () => attachRunningBalances(runningStart, upcomingEvents),
    [runningStart, upcomingEvents],
  );

  const nadir = useMemo(
    () => findNegativeCashNadir(rowsWithBalance),
    [rowsWithBalance],
  );

  const filtered = useMemo(
    () => filterEvents(rowsWithBalance, filter),
    [rowsWithBalance, filter],
  );

  const visible = expanded ? filtered : filtered.slice(0, PAGE_SIZE);
  const canToggle = filtered.length > PAGE_SIZE;

  const filterBtn = (mode: FilterMode, label: string) => (
    <button
      key={mode}
      type="button"
      onClick={() => {
        setFilter(mode);
        setExpanded(false);
      }}
      className={cn(
        "px-2 py-0.5 text-xs rounded border transition-colors",
        filter === mode
          ? "border-line-strong bg-surface text-ink"
          : "border-line text-mute hover:text-ink",
      )}
    >
      {label}
    </button>
  );

  return (
  <div className="sm:col-span-2 lg:col-span-4 border-t border-line pt-3 mt-1">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
        <p className="text-xs text-mute uppercase tracking-wide">
          {projectionEndLabel
            ? `Projeção até ${projectionEndLabel}`
            : `Projeção 30 dias (após ${formatDateBR(asOf)})`}
        </p>
        {nadir ? (
          <span className="text-[11px] px-2 py-0.5 rounded border border-danger/30 bg-critical-bg text-danger tabular-nums">
            Caixa negativo em {formatDateShortBR(nadir.date)} (mín.{" "}
            <FinancialValue kind="currency" value={nadir.balance} />)
          </span>
        ) : null}
      </div>

      <div
        className={cn(
          "grid gap-2 mb-3",
          monthStartBalance !== undefined
            ? "sm:grid-cols-2 lg:grid-cols-4"
            : "sm:grid-cols-3",
        )}
      >
        {monthStartBalance !== undefined ? (
          <div className="rounded border border-line bg-surface/50 px-3 py-2">
            <p className="text-[10px] text-mute uppercase tracking-wide">
              Saldo inicial
            </p>
            <p className="text-sm font-medium text-ink tabular-nums">
              <FinancialValue kind="currency" value={monthStartBalance} />
            </p>
          </div>
        ) : null}
        <div className="rounded border border-line bg-surface/50 px-3 py-2">
          <p className="text-[10px] text-mute uppercase tracking-wide">
            {projectionEndLabel ? "Entradas" : "Entradas 30d"}
          </p>
          <p className="text-sm font-medium text-ok tabular-nums">
            <FinancialValue kind="currency" value={projected30dIn} />
          </p>
        </div>
        <div className="rounded border border-line bg-surface/50 px-3 py-2">
          <p className="text-[10px] text-mute uppercase tracking-wide">
            {projectionEndLabel ? "Saídas" : "Saídas 30d"}
          </p>
          <p className="text-sm font-medium text-warning tabular-nums">
            <FinancialValue kind="currency" value={projected30dOut} />
          </p>
        </div>
        <div className="rounded border border-line bg-surface/50 px-3 py-2">
          <p className="text-[10px] text-mute uppercase tracking-wide">
            {projectionEndLabel
              ? `Saldo final (${projectionEndLabel})`
              : "Saldo em 30d"}
          </p>
          <p
            className={cn(
              "text-sm font-medium tabular-nums",
              projected30dBalance < 0 ? "text-danger" : "text-ink",
            )}
          >
            <FinancialValue kind="currency" value={projected30dBalance} />
          </p>
        </div>
      </div>

      {upcomingEvents.length === 0 ? (
        <p className="text-sm text-mute py-2">
          {projectionEndLabel
            ? "Nenhum lançamento neste mês."
            : "Nenhum lançamento previsto na janela de 30 dias."}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {filterBtn("all", "Todos")}
            {filterBtn("in", "Entradas")}
            {filterBtn("out", "Saídas")}
          </div>

          <div className="overflow-x-auto -mx-1 px-1">
            <table className="w-full min-w-0 text-xs">
              <thead>
                <tr className="text-mute border-b border-line">
                  <th className="text-left font-medium py-1.5 pr-2">Data</th>
                  <th className="hidden sm:table-cell text-left font-medium py-1.5 pr-2">
                    Tipo
                  </th>
                  <th className="text-left font-medium py-1.5 pr-2">
                    Descrição
                  </th>
                  <th className="text-right font-medium py-1.5 pl-2">Valor</th>
                  <th className="text-right font-medium py-1.5 pl-2">
                    Saldo após
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="text-mute py-3 text-center sm:col-span-5"
                    >
                      Nenhum lançamento neste filtro.
                    </td>
                  </tr>
                ) : (
                  visible.map((ev, i) => (
                    <tr
                      key={`${ev.date}-${ev.kind}-${ev.direction}-${ev.amount}-${i}`}
                      className="border-b border-line/60 last:border-0"
                    >
                      <td className="py-1.5 pr-2 text-ink tabular-nums whitespace-nowrap align-top">
                        {formatDateShortBR(ev.date)}
                      </td>
                      <td className="hidden sm:table-cell py-1.5 pr-2 align-top">
                        <Pill variant={kindPillVariant(ev.kind)}>
                          {cashFlowKindDisplayLabel[ev.kind]}
                        </Pill>
                      </td>
                      <td className="py-1.5 pr-2 text-ink align-top">
                        <span className="block">{ev.label}</span>
                        <span className="flex flex-wrap gap-1 mt-1 sm:hidden">
                          <Pill variant={kindPillVariant(ev.kind)}>
                            {cashFlowKindDisplayLabel[ev.kind]}
                          </Pill>
                          {ev.overdue ? (
                            <Pill variant="critical">Atrasada</Pill>
                          ) : null}
                        </span>
                        {ev.overdue ? (
                          <span className="hidden sm:inline-block mt-1">
                            <Pill variant="critical">Atrasada</Pill>
                          </span>
                        ) : null}
                      </td>
                      <td
                        className={cn(
                          "py-1.5 pl-2 text-right tabular-nums whitespace-nowrap align-top",
                          ev.direction === "in" ? "text-ok" : "text-warning",
                        )}
                      >
                        {ev.direction === "in" ? "+" : "−"}
                        <FinancialValue kind="currency" value={ev.amount} />
                      </td>
                      <td
                        className={cn(
                          "py-1.5 pl-2 text-right tabular-nums whitespace-nowrap align-top font-medium",
                          ev.balanceAfter < 0 ? "text-danger" : "text-ink",
                        )}
                      >
                        <FinancialValue kind="currency" value={ev.balanceAfter} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {canToggle ? (
            <div className="mt-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setExpanded((v) => !v)}
              >
                {expanded
                  ? "Mostrar menos"
                  : `Ver todos (${filtered.length})`}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}