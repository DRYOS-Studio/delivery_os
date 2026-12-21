import Link from "next/link";
import { ActivityFeedSection } from "@/components/domain/ActivityFeedSection";
import { TaskCommentsSection } from "@/components/domain/TaskCommentsSection";
import { ChecklistPanel, DeliveriesPanel, ReferencesPanel, ReviewPanel } from "@/components/domain/design-workbench/WorkbenchPanels";
import { WorkbenchTabs } from "@/components/domain/design-workbench/WorkbenchTabs";
import { Pill, type PillVariant } from "@/components/ui/Pill";
import { listActivityForTask } from "@/lib/db/queries/activity";
import { listTaskComments } from "@/lib/db/queries/comments";
import { getDesignWorkbench, listTaskCommentFiles, type DesignWorkbenchData, type WorkbenchFile } from "@/lib/db/queries/design-workbench";
import type { CommentRow } from "@/lib/db/queries/comments";
import type { TaskRow } from "@/lib/db/queries/tasks";
import { createServer } from "@/lib/db/client";
import { getTaskStatusCatalog } from "@/lib/db/queries/task-statuses";
import { statusLabel, statusPillVariant } from "@/lib/tasks/task-status-catalog";
import { taskEditHref } from "@/lib/tasks/tasks-view";
import { formatDateBR, formatDateTimeBR } from "@/lib/utils/date";
import { assigneeDisplayName } from "@/lib/utils/task-assignees";

const EVENT_LABEL = { submitted: "Enviada para revisão", approved: "Aprovada", changes_requested: "Ajustes solicitados", version_added: "Nova versão" } as const;

type Props = {
  task: TaskRow;
  currentUserId: string;
  isAdmin: boolean;
  /** Link de fechar (painel) — ausente na página direta. */
  closeHref?: string;
};

/** Contexto mínimo do cabeçalho via RLS do usuário. */
async function headerContext(operationId: string): Promise<{ operationName: string; clientName: string }> {
  const supabase = await createServer();
  const { data } = await supabase
    .from("operations")
    .select("name, client:clients!fk_operations_client_id ( name )")
    .eq("id", operationId)
    .maybeSingle();
  const client = Array.isArray(data?.client) ? data?.client[0] : data?.client;
  return { operationName: data?.name ?? "—", clientName: client?.name ?? "—" };
}

export async function DesignWorkbench({ task, currentUserId, isAdmin, closeHref }: Props): Promise<React.JSX.Element> {
  if (!task.design) {
    return <p className="text-sm text-mute">Esta tarefa não é de design.</p>;
  }
  const supabase = await createServer();
  const [ctx, data, comments, commentFiles, events, canWriteRes, statusCatalog] = await Promise.all([
    headerContext(task.operationId),
    getDesignWorkbench(task.id, task.design.reviewerId),
    listTaskComments(task.id),
    listTaskCommentFiles(task.id),
    listActivityForTask(task.id),
    supabase.rpc("can_write_task", { t_id: task.id }),
    getTaskStatusCatalog(),
  ]);
  const statusPill = {
    label: statusLabel(task.status, statusCatalog),
    variant: statusPillVariant(task.status, statusCatalog),
  };
  return (
    <DesignWorkbenchView
      task={task}
      statusPill={statusPill}
      currentUserId={currentUserId}
      isAdmin={isAdmin}
      {...(closeHref ? { closeHref } : {})}
      clientName={ctx.clientName}
      operationName={ctx.operationName}
      data={data}
      comments={comments}
      commentFiles={commentFiles}
      activity={<ActivityFeedSection events={events} scope={{ kind: "task", taskId: task.id }} />}
      canWrite={canWriteRes.data === true}
    />
  );
}

type ViewProps = Props & {
  statusPill: { label: string; variant: PillVariant };
  clientName: string;
  operationName: string;
  data: DesignWorkbenchData;
  comments: CommentRow[];
  commentFiles: Record<string, WorkbenchFile[]>;
  activity: React.ReactNode;
  canWrite: boolean;
};

/** Apresentação pura da bancada (dados já autorizados no servidor). */
export function DesignWorkbenchView({ task, statusPill, currentUserId, isAdmin, closeHref, clientName, operationName, data, comments, commentFiles, activity, canWrite }: ViewProps): React.JSX.Element {
  const design = task.design;
  if (!design) return <p className="text-sm text-mute">Esta tarefa não é de design.</p>;
  const ctx = { clientName, operationName };
  const current = data.versions.find((v) => v.isCurrent) ?? null;
  const canDecide = design.reviewerId === currentUserId || isAdmin;
  return (
    <article className="min-w-0" aria-label={`Bancada de design: ${task.title}`}>
      <header className="mb-6 space-y-3 border-b border-line pb-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="font-mono text-[11px] text-mute break-words">{ctx.clientName} · {ctx.operationName}{task.area ? ` · ${task.area.name}` : ""}</p>
            <h1 className="font-display text-xl md:text-2xl font-semibold text-ink break-words">{task.title}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canWrite ? <Link href={taskEditHref(task)} className="text-xs text-oak underline">Editar dados</Link> : null}
            {closeHref ? <Link href={closeHref} scroll={false} className="text-xs text-mute underline">Fechar</Link> : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Pill variant="sage">Design</Pill>
          <Pill variant={statusPill.variant}>{statusPill.label}</Pill>
          <span className={`inline-flex px-2.5 py-1 rounded-pill font-mono text-xs font-semibold ${task.dueDate ? "bg-warning-bg text-warning" : "bg-surface text-mute"}`}>
            {task.dueDate ? `Prazo ${formatDateBR(task.dueDate)}` : "Sem prazo"}
          </span>
        </div>
        <p className="font-mono text-[11px] text-mute break-words">
          Responsáveis: {task.assignees.length > 0 ? task.assignees.map(assigneeDisplayName).join(", ") : "sem responsável"} · Revisor: {data.reviewerName ?? "perfil interno"}
        </p>
      </header>
      <WorkbenchTabs
        tabs={[
          {
            id: "briefing", label: "Briefing", column: "main",
            content: (
              <>
                <div className="bg-card border border-line rounded p-4 space-y-3">
                  <h2 className="font-display text-base font-semibold text-ink">Briefing</h2>
                  <p className="text-sm text-ink-soft whitespace-pre-wrap break-words">{design.briefing}</p>
                  <h3 className="font-mono text-[10px] uppercase text-mute">Texto aprovado</h3>
                  <p className="text-sm text-ink-soft whitespace-pre-wrap break-words">{design.copy}</p>
                  <dl className="grid grid-cols-3 gap-2 text-xs">
                    <div className="min-w-0"><dt className="font-mono text-[10px] uppercase text-mute">Formato</dt><dd className="break-words">{design.format}</dd></div>
                    <div className="min-w-0"><dt className="font-mono text-[10px] uppercase text-mute">Dimensões</dt><dd className="break-words">{design.dimensions}</dd></div>
                    <div><dt className="font-mono text-[10px] uppercase text-mute">Quantidade</dt><dd>{design.quantity}</dd></div>
                  </dl>
                </div>
                <ReferencesPanel taskId={task.id} references={data.references} files={data.referenceFiles} canWrite={canWrite} currentUserId={currentUserId} isAdmin={isAdmin} />
                <ChecklistPanel taskId={task.id} items={data.checklist} canWrite={canWrite} />
              </>
            ),
          },
          {
            id: "entregas", label: "Entregas", column: "main",
            content: (
              <>
                <DeliveriesPanel taskId={task.id} versions={data.versions} canWrite={canWrite} />
                <ReviewPanel
                  taskId={task.id}
                  status={task.status}
                  currentVersionId={current?.id ?? null}
                  approvedVersionId={design.approvedVersionId}
                  canSubmit={canWrite}
                  canDecide={canDecide}
                  reviewerName={data.reviewerName}
                />
              </>
            ),
          },
          {
            id: "conversa", label: "Conversa", column: "side",
            content: (
              <div className="bg-card border border-line rounded p-4">
                <TaskCommentsSection taskId={task.id} comments={comments} currentUserId={currentUserId} isAdmin={isAdmin} commentFiles={commentFiles} />
              </div>
            ),
          },
          {
            id: "atividade", label: "Atividade", column: "side",
            content: (
              <details className="bg-card border border-line rounded p-4" open={false}>
                <summary className="cursor-pointer font-display text-base font-semibold text-ink">Histórico de revisão e atividade</summary>
                <ul className="mt-3 space-y-2">
                  {data.reviewEvents.map((e) => (
                    <li key={e.id} className="text-xs border-l-2 border-line pl-2">
                      <span className="font-medium text-ink">{EVENT_LABEL[e.action]}</span>{" "}
                      <span className="font-mono text-mute">{e.actorName ?? "perfil interno"} · {formatDateTimeBR(e.createdAt)}</span>
                      {e.reason ? <p className="text-ink-soft whitespace-pre-wrap break-words">{e.reason}</p> : null}
                    </li>
                  ))}
                </ul>
                {activity}
              </details>
            ),
          },
        ]}
      />
    </article>
  );
}
