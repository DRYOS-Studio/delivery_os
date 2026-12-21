import Link from "next/link";
import type { ClientHubTask } from "@/lib/db/queries/client-hub";
import { Pill } from "@/components/ui/Pill";
import { formatDateBR } from "@/lib/utils/date";
import {
  defaultTaskStatusCatalog,
  statusLabel,
  statusPillVariant,
} from "@/lib/tasks/task-status-catalog";

const catalog = defaultTaskStatusCatalog();

type Props = {
  tasks: ClientHubTask[];
};

export function ClientHubTasksSection({ tasks }: Props): React.JSX.Element {
  return (
    <section className="mb-9">
      <div className="flex items-center gap-2 mb-4">
        <h2 className="font-display text-lg font-semibold text-ink">
          Tarefas abertas
        </h2>
        <span className="font-mono text-xs text-mute bg-surface border border-line rounded-pill px-2 py-0.5">
          {tasks.length}
        </span>
      </div>

      {tasks.length === 0 ? (
        <div className="bg-card border border-line rounded p-7 text-center">
          <p className="font-body text-sm text-mute">
            Nenhuma tarefa aberta neste cliente.
          </p>
        </div>
      ) : (
        <ul className="bg-card border border-line rounded shadow-sm divide-y divide-line">
          {tasks.map((task) => {
            const href = task.areaId
              ? `/operations/${task.operationId}/areas/${task.id}/edit`
              : task.frenteId
                ? `/operations/${task.operationId}/frentes/${task.frenteId}/tasks/${task.id}/edit`
                : `/operations/${task.operationId}`;
            return (
              <li key={task.id} className="p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <Link href={href} className="font-body text-sm font-medium text-ink hover:underline break-words">
                    {task.title}
                  </Link>
                  <p className="font-mono text-[10px] text-mute break-words">
                    {task.operationName}
                    {task.frenteName ? ` · ${task.frenteName}` : ""}
                    {task.areaName ? ` · Área ${task.areaName}` : ""}
                  </p>
                  {task.assigneeNames.length > 0 ? (
                    <p className="font-mono text-[10px] text-mute-soft">
                      {task.assigneeNames.join(", ")}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Pill variant={statusPillVariant(task.status, catalog)} showDot>
                    {statusLabel(task.status, catalog)}
                  </Pill>
                  {task.dueDate ? (
                    <span className="font-mono text-[10px] text-mute">
                      Prazo {formatDateBR(task.dueDate)}
                    </span>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}