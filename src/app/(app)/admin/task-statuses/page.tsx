import { TaskStatusCatalogManager } from "@/components/domain/TaskStatusCatalogManager";
import { PageHeader } from "@/components/layout/PageHeader";
import { requireAdmin } from "@/lib/auth/server";
import { listTaskStatusCatalogForAdmin } from "@/lib/db/queries/task-statuses";

export default async function Page() {
  await requireAdmin();
  const statuses = await listTaskStatusCatalogForAdmin();

  return (
    <>
      <PageHeader
        title="Status de tarefas"
        subtitle="Configure colunas do Kanban, filtros abertos/concluídos e opções dos formulários — sem deploy."
      />
      <TaskStatusCatalogManager statuses={statuses} />
    </>
  );
}