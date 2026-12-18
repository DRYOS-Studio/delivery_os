import { notFound } from "next/navigation";
import { TaskTemplateForm } from "@/components/domain/TaskTemplateForm";
import { PageHeader } from "@/components/layout/PageHeader";
import { getTaskTemplate } from "@/lib/db/queries/task-templates";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const template = await getTaskTemplate(id);
  if (!template) notFound();

  return (
    <>
      <PageHeader title="Editar modelo" subtitle={template.name} />
      <TaskTemplateForm mode="edit" initialData={template} />
    </>
  );
}