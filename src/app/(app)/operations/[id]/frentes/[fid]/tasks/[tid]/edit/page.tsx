import Link from "next/link";
import { notFound } from "next/navigation";
import { TaskForm } from "@/components/domain/TaskForm";
import { TaskListItem } from "@/components/domain/TaskListItem";
import { PageHeader } from "@/components/layout/PageHeader";
import { getProfile, requireUser } from "@/lib/auth/server";
import { listActivityForTask } from "@/lib/db/queries/activity";
import { listTaskComments } from "@/lib/db/queries/comments";
import { listTaskCommentFiles } from "@/lib/db/queries/design-workbench";
import { getFrenteDetail } from "@/lib/db/queries/frentes";
import { listIncidentsByOperation } from "@/lib/db/queries/incidents";
import { listTaskAssigneeOptions } from "@/lib/db/queries/persons";
import { withCurrentAssignees } from "@/lib/utils/task-assignees";
import { listQuickWinsByOperation } from "@/lib/db/queries/quick-wins";
import {
  getTask,
  listEligibleParents,
  listSubtasksOf,
} from "@/lib/db/queries/tasks";
import { ActivityFeedSection } from "@/components/domain/ActivityFeedSection";
import { TaskCommentsSection } from "@/components/domain/TaskCommentsSection";
import { TaskWhatsAppChargeButton } from "@/components/domain/TaskWhatsAppChargeButton";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string; fid: string; tid: string }>;
}) {
  await requireUser();
  const { id, fid, tid } = await params;
  const [profile, frente, task, assignees, quickWins, incidents] = await Promise.all([
    getProfile(),
    getFrenteDetail(fid),
    getTask(tid),
    listTaskAssigneeOptions(id),
    listQuickWinsByOperation(id),
    listIncidentsByOperation(id, { excludeCancelled: true }),
  ]);
  if (!frente || frente.operationId !== id) notFound();
  if (!task || task.frenteId !== fid) notFound();
  const assigneeOptions = withCurrentAssignees(assignees, task.assignees);

  // Subtarefa não pode ter filhas (hierarquia de 1 nível, enforce_task_parent)
  // — pula a query em vez de confiar que ela voltaria vazia.
  const [subtasks, activityEvents, taskComments, commentFiles] = await Promise.all([
    task.parentTaskId === null
      ? listSubtasksOf(tid)
      : Promise.resolve([]),
    listActivityForTask(tid),
    listTaskComments(tid),
    listTaskCommentFiles(tid),
  ]);
  // Task com subtarefas não pode virar subtarefa → não oferece pai.
  const childCount = subtasks.length;
  const parents =
    childCount > 0 ? [] : await listEligibleParents(fid, tid);
  const isAdmin = profile?.role === "admin";

  return (
    <>
      <PageHeader
        title="Editar tarefa"
        subtitle={`Frente: ${frente.name}`}
        actions={task.taskKind === "design" ? <Link href={`/tasks/${task.id}`} className="text-sm text-oak underline">Abrir bancada de design</Link> : undefined}
      />
      {task.sourceMeetingId && (
        <p className="text-sm text-mute mb-4">
          Originada na reunião{" "}
          <Link
            href={`/operations/${id}/meetings/${task.sourceMeetingId}`}
            className="text-oak hover:underline"
          >
            {task.sourceMeetingTitle ?? "Ver reunião"}
          </Link>
        </p>
      )}
      <TaskForm
        mode="edit"
        frenteId={fid}
        operationId={id}
        initialData={task}
        assignees={assigneeOptions}
        quickWins={quickWins.map((q) => ({ id: q.id, title: q.title }))}
        incidents={incidents.map((i) => ({ id: i.id, title: i.title }))}
        parents={parents}
        isAdmin={isAdmin}
      />
      {task.assignees.length > 0 && (
        <div className="mt-4">
          <TaskWhatsAppChargeButton taskId={tid} />
        </div>
      )}
      <ActivityFeedSection
        events={activityEvents}
        scope={{ kind: "task", taskId: tid }}
      />
      {profile?.user?.id ? (
        <TaskCommentsSection
          taskId={tid}
          comments={taskComments}
          currentUserId={profile.user.id}
          isAdmin={isAdmin}
          commentFiles={commentFiles}
        />
      ) : null}
      {subtasks.length > 0 && (
        <section className="mt-9">
          <h2 className="font-display text-lg text-ink font-semibold mb-4">
            Subtarefas
          </h2>
          <div className="bg-card border border-line rounded shadow-sm overflow-hidden">
            <ul>
              {subtasks.map((s) => (
                <TaskListItem
                  key={s.id}
                  task={s}
                  operationId={id}
                  isAdmin={isAdmin}
                  isSubtask
                />
              ))}
            </ul>
          </div>
        </section>
      )}
    </>
  );
}
