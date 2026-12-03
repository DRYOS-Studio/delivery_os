import { notFound, redirect } from "next/navigation";
import { DesignWorkbench } from "@/components/domain/design-workbench/DesignWorkbench";
import { requireInternalUser } from "@/lib/auth/server";
import { getTask } from "@/lib/db/queries/tasks";
import { parseTaskPanelId, taskEditHref } from "@/lib/tasks/tasks-view";

/** URL estável e compartilhável da bancada. Geral continua no fluxo de edição atual. */
export default async function Page({ params }: { params: Promise<{ tid: string }> }) {
  const { tid } = await params;
  const profile = await requireInternalUser();
  const id = parseTaskPanelId(tid);
  if (!id) notFound();
  const task = await getTask(id);
  if (!task) notFound();
  if (task.taskKind !== "design" || !task.design) redirect(taskEditHref(task));
  return <DesignWorkbench task={task} currentUserId={profile.user.id} isAdmin={profile.role === "admin"} />;
}
