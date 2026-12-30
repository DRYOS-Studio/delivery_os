"use client";

import Link from "next/link";
import { FinancialValue } from "@/components/financial-privacy/FinancialValue";
import { OperationOpenTasksCell } from "@/components/domain/OperationOpenTasksCell";
import { Button } from "@/components/ui/Button";
import { ClickableTableBodyRow } from "@/components/ui/ClickableTableBodyRow";
import { MobileListItem } from "@/components/ui/MobileListItem";
import { Pill } from "@/components/ui/Pill";
import type { OperationListItem } from "@/lib/db/queries/operations";
import type {
  OperationTaskCounts,
  OperationTaskCountsFetchResult,
} from "@/lib/operations/operation-open-task-counts";
import {
  statusLabel,
  statusPillVariant,
} from "@/lib/utils/operation-status";

export function OperationsTable({
  operations,
  hasSearch,
  isAdmin = true,
  taskCountsByOperationId,
  taskCountsFailed = false,
}: {
  operations: OperationListItem[];
  hasSearch: boolean;
  isAdmin?: boolean;
  taskCountsByOperationId?: Record<string, OperationTaskCounts>;
  taskCountsFailed?: boolean;
}) {
  if (operations.length === 0) {
    return (
      <div className="text-center py-14 border border-line rounded bg-card">
        {hasSearch ? (
          <>
            <p className="font-display text-lg text-mute">
              Nenhuma Operação para essa busca.
            </p>
            <Link
              href="/operations"
              className="inline-block mt-3 font-mono text-xs text-oak hover:underline"
            >
              limpar busca
            </Link>
          </>
        ) : isAdmin ? (
          <>
            <p className="font-display text-lg text-mute">
              Nenhuma Operação cadastrada.
            </p>
            <Link href="/operations/new" className="inline-block mt-4">
              <Button variant="sage">Nova operação</Button>
            </Link>
          </>
        ) : (
          <>
            <p className="font-display text-lg text-mute">
              Você ainda não foi atribuído a nenhuma Operação.
            </p>
            <p className="font-mono text-xs text-mute mt-2">
              Peça pra um admin te adicionar.
            </p>
          </>
        )}
      </div>
    );
  }

  return (
    <>
      {/* Mobile: card list */}
      <ul className="md:hidden bg-card border border-line rounded shadow-sm overflow-hidden">
        {operations.map((op) => (
          <MobileListItem
            key={op.id}
            href={`/operations/${op.id}`}
            title={op.name}
            subtitle={op.clientName}
            pills={
              <>
                <Pill variant="oak" showDot>
                  {op.catalogLineLabel}
                </Pill>
                <Pill variant={statusPillVariant(op.status)}>
                  {statusLabel(op.status)}
                </Pill>
              </>
            }
            meta={
              <MobileTasksMeta
                op={op}
                failed={taskCountsFailed}
                {...(taskCountsByOperationId?.[op.id]
                  ? { counts: taskCountsByOperationId[op.id] }
                  : {})}
              />
            }
            {...(isAdmin
              ? {
                  trailingValue: (
                    <FinancialValue
                      kind="currency"
                      value={op.monthlyRecurringRevenue}
                    />
                  ),
                }
              : {})}
          />
        ))}
      </ul>

      {/* Desktop: table */}
      <div className="hidden md:block bg-card border border-line rounded shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line">
              <Th>Cliente</Th>
              <Th>Operação</Th>
              <Th>Linha</Th>
              <Th>Status</Th>
              {isAdmin && <Th>MRR</Th>}
              <Th>Frentes</Th>
              <Th>Tarefas abertas</Th>
            </tr>
          </thead>
          <tbody>
            {operations.map((op) => (
              <ClickableTableBodyRow
                key={op.id}
                href={`/operations/${op.id}`}
                ariaLabel={`Abrir operação ${op.name}`}
              >
                <Td className="font-medium text-ink">{op.clientName}</Td>
                <Td className="text-ink-soft">{op.name}</Td>
                <Td>
                  <Pill variant="oak" showDot>
                    {op.catalogLineLabel}
                  </Pill>
                </Td>
                <Td>
                  <Pill variant={statusPillVariant(op.status)}>
                    {statusLabel(op.status)}
                  </Pill>
                </Td>
                {isAdmin && (
                  <Td className="font-mono text-xs text-mute">
                    <FinancialValue
                      kind="currency"
                      value={op.monthlyRecurringRevenue}
                    />
                  </Td>
                )}
                <Td>
                  <Pill variant="neutral">{op.activeFrentes}</Pill>
                </Td>
                <Td>
                  <OperationOpenTasksCell
                    failed={taskCountsFailed}
                    {...(taskCountsByOperationId?.[op.id]
                      ? { counts: taskCountsByOperationId[op.id] }
                      : {})}
                  />
                </Td>
              </ClickableTableBodyRow>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function MobileTasksMeta({
  op,
  counts,
  failed,
}: {
  op: OperationListItem;
  counts?: OperationTaskCounts;
  failed?: boolean;
}) {
  const frentes = `${op.activeFrentes} ${op.activeFrentes === 1 ? "frente" : "frentes"}`;
  if (failed) {
    return (
      <span className="font-mono text-[10px] text-mute">
        {frentes} · tarefas indisponíveis
      </span>
    );
  }
  if (counts === undefined) {
    return <span className="font-mono text-[10px] text-mute">{frentes}</span>;
  }
  return (
    <span className="font-mono text-[10px] text-mute">
      {frentes} · {counts.open}{" "}
      {counts.open === 1 ? "tarefa aberta" : "tarefas abertas"}
      {counts.overdue > 0
        ? ` · ${counts.overdue} atrasada${counts.overdue === 1 ? "" : "s"}`
        : ""}
      {counts.blocked > 0
        ? ` · ${counts.blocked} bloqueada${counts.blocked === 1 ? "" : "s"}`
        : ""}
      {counts.waitingClient > 0 ? ` · ${counts.waitingClient} aguard. cliente` : ""}
    </span>
  );
}

function Th({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <th
      className={`font-mono text-[10px] uppercase tracking-wide text-mute font-medium px-4 py-3 text-left ${className ?? ""}`}
    >
      {children}
    </th>
  );
}

function Td({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <td className={`px-4 py-3 ${className ?? ""}`}>{children}</td>;
}

/** Tipagem auxiliar para a página (evita reexportar tipos internos). */
export type OperationsTableTaskCountsResult = OperationTaskCountsFetchResult;