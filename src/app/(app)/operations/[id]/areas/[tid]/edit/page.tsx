import { notFound } from "next/navigation";
import { ActivityFeedSection } from "@/components/domain/ActivityFeedSection";
import { TaskCommentsSection } from "@/components/domain/TaskCommentsSection";
import { AreaTaskForm } from "@/components/domain/AreaTaskForm";
import { PageHeader } from "@/components/layout/PageHeader";
import { getProfile, requireUser } from "@/lib/auth/server";
import { listAreas } from "@/lib/db/queries/areas";
import { getOperation } from "@/lib/db/queries/operations";
import { listTaskAssigneeOptions } from "@/lib/db/queries/persons";
import { withCurrentAssignees } from "@/lib/utils/task-assignees";
import { listActivityForTask } from "@/lib/db/queries/activity";
import { listTaskComments } from "@/lib/db/queries/comments";
import { listTaskCommentFiles } from "@/lib/db/queries/design-workbench";
import { getTask } from "@/lib/db/queries/tasks";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string; tid: string }>;
}) {
  await requireUser();
  const { id, tid } = await params;
  const [profile, operation, task, assignees, areas, activityEvents, taskComments, commentFiles] =
    await Promise.all([
      getProfile(),
      getOperation(id),
      getTask(tid),
      listTaskAssigneeOptions(id),
      listAreas(),
      listActivityForTask(tid),
      listTaskComments(tid),
      listTaskCommentFiles(tid),
    ]);
  if (!operation) notFound();
  // Só tarefa de área desta Operação.
  if (!task || task.operationId !== id || task.areaId === null) notFound();
  const assigneeOptions = withCurrentAssignees(assignees, task.assignees);

  return (
    <>
      <PageHeader
        title="Editar tarefa de área"
        subtitle={`Operação: ${operation.name}`}
      />
      <AreaTaskForm
        mode="edit"
        operationId={id}
        initialData={task}
        assignees={assigneeOptions}
        areas={areas.map((a) => ({ id: a.id, name: a.name }))}
        isAdmin={profile?.role === "admin"}
      />
      <ActivityFeedSection
        events={activityEvents}
        scope={{ kind: "task", taskId: tid }}
      />
      {profile?.user?.id ? (
        <TaskCommentsSection
          taskId={tid}
          comments={taskComments}
          currentUserId={profile.user.id}
          isAdmin={profile.role === "admin"}
          commentFiles={commentFiles}
        />
      ) : null}
    </>
  );
}
