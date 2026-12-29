import { Plus } from "lucide-react";
import Link from "next/link";
import { OperationsSearch } from "@/components/domain/OperationsSearch";
import { OperationsStatusTabs } from "@/components/domain/OperationsStatusTabs";
import { OperationsTable } from "@/components/domain/OperationsTable";
import { RestoreButton } from "@/components/domain/RestoreButton";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { getProfile } from "@/lib/auth/server";
import {
  countActiveOperations,
  listOperations,
} from "@/lib/db/queries/operations";
import { fetchOperationOpenTaskCounts } from "@/lib/operations/operation-open-task-counts";
import {
  countOperationsForStatusChips,
  countTerminalNonArchived,
  filterOperationsByStatus,
  operationsListSubtitle,
} from "@/lib/operations/operations-list-status";
import { normalizeStatusFilter } from "@/lib/utils/status-filter";

type SearchParams = Promise<{ q?: string; status?: string }>;

export default async function Page({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { q, status: statusRaw } = await searchParams;
  const status = normalizeStatusFilter(statusRaw);

  const [operations, activeCount, profile] = await Promise.all([
    listOperations({ search: q, includeArchived: true }),
    countActiveOperations(),
    getProfile(),
  ]);
  const isAdmin = profile?.role === "admin";
  const active = operations.filter((o) => o.archivedAt === null);
  const archived = operations.filter((o) => o.archivedAt !== null);

  const chipCounts = countOperationsForStatusChips(active);
  const filteredActive = filterOperationsByStatus(active, status);
  const terminalCount = countTerminalNonArchived(active);
  const subtitle = operationsListSubtitle(activeCount, terminalCount);

  const taskCountsResult = await fetchOperationOpenTaskCounts(
    filteredActive.map((o) => o.id),
  );
  const taskCountsByOperationId =
    taskCountsResult.ok ? taskCountsResult.byOperationId : undefined;
  const taskCountsFailed = !taskCountsResult.ok;

  return (
    <>
      <PageHeader
        title="Operações"
        subtitle={subtitle}
        actions={
          isAdmin ? (
            <Link href="/operations/new">
              <Button variant="sage">
                <Plus className="w-4 h-4" strokeWidth={1.75} />
                Nova operação
              </Button>
            </Link>
          ) : null
        }
      />
      <OperationsSearch initialQuery={q ?? ""} statusFilter={status} />
      <OperationsStatusTabs
        counts={chipCounts}
        active={status}
        {...(q ? { searchQuery: q } : {})}
      />
      <OperationsTable
        operations={filteredActive}
        hasSearch={!!q || status !== "todas"}
        isAdmin={isAdmin}
        taskCountsFailed={taskCountsFailed}
        {...(taskCountsByOperationId
          ? { taskCountsByOperationId }
          : {})}
      />

      {isAdmin && archived.length > 0 && (
        <section className="mt-10">
          <h2 className="font-display text-base text-ink font-semibold mb-3">
            Arquivadas
            <span className="font-mono text-[10px] text-mute uppercase tracking-wide ml-2">
              {archived.length}
            </span>
          </h2>
          <div className="bg-card border border-line rounded divide-y divide-line">
            {archived.map((o) => (
              <div
                key={o.id}
                className="flex items-center justify-between px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm text-ink-soft truncate">{o.name}</p>
                  <p className="font-mono text-[10px] text-mute-soft">
                    {o.clientName}
                  </p>
                </div>
                <RestoreButton kind="operation" id={o.id} name={o.name} />
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}