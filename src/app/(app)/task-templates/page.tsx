import { Plus } from "lucide-react";
import Link from "next/link";
import { ApplyTaskTemplateDialog } from "@/components/domain/ApplyTaskTemplateDialog";
import { TaskTemplateRowActions } from "@/components/domain/TaskTemplateRowActions";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { listOperationsWithFrentes } from "@/lib/db/queries/operations";
import { listTaskTemplates } from "@/lib/db/queries/task-templates";

export default async function Page() {
  const [templates, operations] = await Promise.all([
    listTaskTemplates(),
    listOperationsWithFrentes(),
  ]);

  const active = templates.filter((t) => !t.archivedAt);
  const archived = templates.filter((t) => t.archivedAt);
  const templatePicks = active.map((t) => ({ id: t.id, name: t.name }));
  const operationPicks = operations.map((o) => ({
    id: o.id,
    name: o.name,
    clientName: o.clientName,
    frentes: o.frentes,
  }));

  return (
    <>
      <PageHeader
        title="Modelos de tarefas"
        subtitle="Biblioteca global fora das Operações. Aplique sob demanda em qualquer Frente."
        actions={
          <>
            {templatePicks.length > 0 && operationPicks.length > 0 && (
              <ApplyTaskTemplateDialog
                templates={templatePicks}
                operations={operationPicks}
              />
            )}
            <Link href="/task-templates/new">
              <Button variant="primary" size="sm">
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                Novo modelo
              </Button>
            </Link>
          </>
        }
      />

      {active.length === 0 ? (
        <div className="bg-card border border-line rounded p-7 text-center text-sm text-mute">
          Nenhum modelo ativo. Crie o primeiro para reutilizar fluxos como onboarding ou
          solicitações criativas.
        </div>
      ) : (
        <div className="bg-card border border-line rounded divide-y divide-line">
          {active.map((t) => (
            <div
              key={t.id}
              className="p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4"
            >
              <div className="flex-1 min-w-0">
                <Link
                  href={`/task-templates/${t.id}`}
                  className="font-display text-base text-ink font-semibold hover:text-oak"
                >
                  {t.name}
                </Link>
                {t.category && (
                  <Pill variant="neutral" className="ml-2 align-middle">
                    {t.category}
                  </Pill>
                )}
                {t.description && (
                  <p className="text-sm text-mute mt-1 line-clamp-2">{t.description}</p>
                )}
                {t.tags?.length ? (
                  <p className="font-mono text-[10px] text-mute-soft mt-1">
                    {t.tags.join(" · ")}
                  </p>
                ) : null}
              </div>
              <TaskTemplateRowActions id={t.id} archived={false} />
            </div>
          ))}
        </div>
      )}

      {archived.length > 0 && (
        <section className="mt-10">
          <h2 className="font-display text-base font-semibold text-ink mb-3">
            Arquivados
          </h2>
          <div className="bg-card border border-line rounded divide-y divide-line opacity-80">
            {archived.map((t) => (
              <div key={t.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <span className="text-sm text-mute flex-1">{t.name}</span>
                <TaskTemplateRowActions id={t.id} archived />
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}