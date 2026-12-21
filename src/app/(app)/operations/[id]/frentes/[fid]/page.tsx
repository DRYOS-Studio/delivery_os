import { notFound } from "next/navigation";
import Link from "next/link";
import { FrenteMetaCard } from "@/components/domain/FrenteMetaCard";
import { TasksSection } from "@/components/domain/TasksSection";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { getProfile, requireUser } from "@/lib/auth/server";
import { getFrenteDetail } from "@/lib/db/queries/frentes";
import {
  listRepositoryLinksForFrente,
  listRepositoryLinksScopedToFrenteOnly,
} from "@/lib/db/queries/repository-links";
import { canWriteOperation } from "@/lib/db/queries/operation-members";
import { getTaskStatusCatalog } from "@/lib/db/queries/task-statuses";
import {
  isOpenStatus,
  listTasksByFrente,
  type TaskRow,
} from "@/lib/db/queries/tasks";
import { isDoneStatus } from "@/lib/tasks/task-status-catalog";

type Filter = "open" | "done" | "all";

function applyFilter(
  tasks: TaskRow[],
  filter: Filter,
  catalog: Awaited<ReturnType<typeof getTaskStatusCatalog>>,
): TaskRow[] {
  if (filter === "all") return tasks;
  if (filter === "done") {
    return tasks.filter((t) => isDoneStatus(t.status, catalog));
  }
  return tasks.filter((t) => isOpenStatus(t.status, catalog));
}

function normalizeFilter(raw: string | undefined): Filter {
  if (raw === "done" || raw === "all") return raw;
  return "open";
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; fid: string }>;
  searchParams: Promise<{ filter?: string }>;
}) {
  await requireUser();
  const { id, fid } = await params;
  const { filter: filterRaw } = await searchParams;
  const filter = normalizeFilter(filterRaw);

  const [profile, frente, tasks, taskStatusCatalog] = await Promise.all([
    getProfile(),
    getFrenteDetail(fid),
    listTasksByFrente(fid),
    getTaskStatusCatalog(),
  ]);
  if (!frente || frente.operationId !== id) notFound();

  const [repositoryLinks, frenteOnlyLinks] = await Promise.all([
    listRepositoryLinksForFrente(frente.clientId, id, fid),
    listRepositoryLinksScopedToFrenteOnly(fid),
  ]);

  const isAdmin = profile?.role === "admin";
  const canWrite = await canWriteOperation(id);
  const filtered = applyFilter(tasks, filter, taskStatusCatalog);
  // Contagem de Frente exclui subtarefas pra não inflar o "abertas" do header.
  const topLevel = tasks.filter((t) => !t.parentTaskId);
  const totalOpen = topLevel.filter((t) => isOpenStatus(t.status, taskStatusCatalog)).length;
  const totalDone = topLevel.filter((t) => isDoneStatus(t.status, taskStatusCatalog)).length;
  const totalAll = topLevel.length;

  // Totais de subtarefas por pai (lista completa, independe do filtro de status).
  const subtaskTotals: Record<string, { done: number; total: number }> = {};
  for (const t of tasks) {
    if (!t.parentTaskId) continue;
    const acc = (subtaskTotals[t.parentTaskId] ??= { done: 0, total: 0 });
    acc.total += 1;
    if (t.status === "done") acc.done += 1;
  }

  return (
    <>
      <PageHeader
        title={frente.name}
        subtitle={
          <Link
            href={`/operations/${id}`}
            className="text-mute hover:text-ink"
          >
            ← Voltar para Operação
          </Link>
        }
        actions={
          canWrite ? (
            <Link href={`/operations/${id}/frentes/${fid}/tasks/new`}>
              <Button variant="sage" size="sm">
                + Nova tarefa
              </Button>
            </Link>
          ) : undefined
        }
      />
      <FrenteMetaCard
        frente={frente}
        repositoryLinks={repositoryLinks}
        frenteOnlyLinks={frenteOnlyLinks}
        canManageRepos={canWrite}
      />
      <TasksSection
        tasks={filtered}
        frenteId={fid}
        operationId={id}
        isAdmin={isAdmin}
        canWrite={canWrite}
        filter={filter}
        totalOpen={totalOpen}
        totalDone={totalDone}
        totalAll={totalAll}
        subtaskTotals={subtaskTotals}
      />
    </>
  );
}
