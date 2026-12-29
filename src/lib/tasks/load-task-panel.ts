import { listTaskComments } from "@/lib/db/queries/comments";
import { listTaskCommentFiles } from "@/lib/db/queries/design-workbench";
import { listTaskAssigneeOptions } from "@/lib/db/queries/persons";
import { getTask, listSubtasksOf, type TaskRow } from "@/lib/db/queries/tasks";
import { withCurrentAssignees } from "@/lib/utils/task-assignees";

export type TaskGeneralPanelData = {
  task: TaskRow;
  assigneeOptions: Awaited<ReturnType<typeof listTaskAssigneeOptions>>;
  subtasks: Awaited<ReturnType<typeof listSubtasksOf>>;
  comments: Awaited<ReturnType<typeof listTaskComments>>;
  commentFiles: Awaited<ReturnType<typeof listTaskCommentFiles>>;
};

/** Dados do painel lateral (tarefa geral já validada por `getTask`). */
export async function loadTaskGeneralPanelForRow(
  task: TaskRow,
): Promise<TaskGeneralPanelData | null> {
  if (task.taskKind === "design") return null;

  const operationId = task.operationId;
  const taskId = task.id;
  const [assignees, subtasks, comments, commentFiles] = await Promise.all([
    listTaskAssigneeOptions(operationId),
    task.parentTaskId === null ? listSubtasksOf(taskId) : Promise.resolve([]),
    listTaskComments(taskId),
    listTaskCommentFiles(taskId),
  ]);

  return {
    task,
    assigneeOptions: withCurrentAssignees(assignees, task.assignees),
    subtasks,
    comments,
    commentFiles,
  };
}

/** Dados do painel lateral — só quando `?task=` está na URL. */
export async function loadTaskGeneralPanel(
  taskId: string,
): Promise<TaskGeneralPanelData | null> {
  const task = await getTask(taskId);
  if (!task) return null;
  return loadTaskGeneralPanelForRow(task);
}