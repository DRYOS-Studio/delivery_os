import { TaskTemplateForm } from "@/components/domain/TaskTemplateForm";
import { PageHeader } from "@/components/layout/PageHeader";

export default function Page(): React.JSX.Element {
  return (
    <>
      <PageHeader
        title="Novo modelo"
        subtitle="Metadados do fluxo reutilizável. Em seguida, adicione tarefas e subtarefas."
      />
      <TaskTemplateForm mode="create" />
    </>
  );
}