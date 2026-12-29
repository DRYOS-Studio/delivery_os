import Link from "next/link";
import { MyTaskListItem } from "@/components/domain/MyTaskListItem";
import type { CrossFrenteTaskRow } from "@/lib/db/queries/tasks";
import { topLevelTasksInList } from "@/lib/tasks/task-list-grouping";
import type { HomeQueueSections } from "@/lib/home/home-queue";

type SectionProps = {
  title: string;
  tasks: CrossFrenteTaskRow[];
  emptyLine: string;
  today: string;
};

function QueueSection({ title, tasks, emptyLine, today }: SectionProps) {
  const visible = topLevelTasksInList(tasks);
  return (
    <div className="mb-5 last:mb-0">
      <h3 className="font-mono text-[11px] uppercase tracking-wide text-mute mb-2">
        {title}
      </h3>
      {visible.length === 0 ? (
        <p className="text-sm text-mute py-1">{emptyLine}</p>
      ) : (
        <div className="bg-card border border-line rounded shadow-sm overflow-hidden">
          <ul>
            {visible.map((t) => (
              <MyTaskListItem key={t.id} task={t} asListItem today={today} />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

type Props = {
  queue: HomeQueueSections;
  missingPersonLink: boolean;
  today: string;
};

export function HomeMyQueue({ queue, missingPersonLink, today }: Props) {
  const anyTasks =
    queue.overdue.length + queue.today.length + queue.inProgress.length > 0;

  return (
    <section className="mb-8">
      <div className="flex items-baseline justify-between gap-3 mb-4">
        <h2 className="font-display text-lg text-ink font-semibold">
          Minha fila
        </h2>
        <Link
          href="/tasks?filter=open"
          className="font-mono text-xs text-oak hover:underline shrink-0"
        >
          Ver minha fila em Tarefas
        </Link>
      </div>

      {missingPersonLink && (
        <p className="text-sm text-oak mb-3">
          Seu usuário ainda não está vinculado a uma pessoa interna — a fila
          mostra tarefas visíveis ao seu perfil, não a de outro membro.
        </p>
      )}

      {!anyTasks && !missingPersonLink ? (
        <p className="text-sm text-mute">Nada na fila agora.</p>
      ) : (
        <>
          <QueueSection
            title="Atrasadas"
            tasks={queue.overdue}
            emptyLine="Nada atrasado hoje."
            today={today}
          />
          <QueueSection
            title="Hoje"
            tasks={queue.today}
            emptyLine="Nenhuma tarefa vence hoje."
            today={today}
          />
          <QueueSection
            title="Em andamento"
            tasks={queue.inProgress}
            emptyLine="Nenhuma em execução ou bloqueada."
            today={today}
          />
        </>
      )}
    </section>
  );
}