import Link from "next/link";
import { notFound } from "next/navigation";
import { ApplyTaskTemplateDialog } from "@/components/domain/ApplyTaskTemplateDialog";
import { TaskTemplateItemsEditor } from "@/components/domain/TaskTemplateItemsEditor";
import { TaskTemplateRowActions } from "@/components/domain/TaskTemplateRowActions";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { listOperationsWithFrentes } from "@/lib/db/queries/operations";
import { getTaskStatusCatalog } from "@/lib/db/queries/task-statuses";
import {
  getTaskTemplate,
  listTaskTemplateItems,
} from "@/lib/db/queries/task-templates";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [template, items, operations, statusCatalog] = await Promise.all([
    getTaskTemplate(id),
    listTaskTemplateItems(id),
    listOperationsWithFrentes(),
    getTaskStatusCatalog(),
  ]);
  const statusOptions = statusCatalog
    .filter((s) => s.isActive && !s.archivedAt)
    .map((s) => ({ key: s.key, label: s.label }));
  if (!template) notFound();

  const templatePicks = [{ id: template.id, name: template.name }];
  const operationPicks = operations.map((o) => ({
    id: o.id,
    name: o.name,
    clientName: o.clientName,
    frentes: o.frentes,
  }));

  return (
    <>
      <PageHeader
        title={template.name}
        subtitle={
          template.archivedAt ? (
            <Pill variant="warning">Arquivado</Pill>
          ) : (
            template.description ?? "Modelo global de tarefas"
          )
        }
        actions={
          <>
            {!template.archivedAt && operationPicks.length > 0 && (
              <ApplyTaskTemplateDialog
                templates={templatePicks}
                operations={operationPicks}
                initialTemplateId={template.id}
              />
            )}
            <Link href={`/task-templates/${id}/edit`}>
              <Button variant="ghost" size="sm">
                Editar metadados
              </Button>
            </Link>
            <TaskTemplateRowActions
              id={template.id}
              archived={template.archivedAt != null}
            />
          </>
        }
      />

      {template.category && (
        <p className="text-sm text-mute mb-4">
          Categoria: <span className="text-ink">{template.category}</span>
        </p>
      )}

      <TaskTemplateItemsEditor
        templateId={id}
        initialItems={items}
        statusOptions={statusOptions}
      />
    </>
  );
}