import { ClipboardList } from "lucide-react";
import type { PublicWaitingClientTask } from "@/lib/db/queries/public-portal-dto";
import { formatDateBR } from "@/lib/utils/date";

export function PublicWaitingOnYou({
  tasks,
}: {
  tasks: PublicWaitingClientTask[];
}): React.JSX.Element {
  if (tasks.length === 0) return <></>;

  return (
    <section className="mb-10">
      <h2
        className="font-display text-xl sm:text-2xl font-semibold text-ink mb-4"
        style={{ letterSpacing: "-0.02em" }}
      >
        Aguardando você
      </h2>
      <ul className="bg-card border border-line rounded-lg overflow-hidden divide-y divide-line">
        {tasks.map((task) => (
          <li
            key={task.id}
            className="flex items-start gap-3 px-5 py-4 sm:px-6"
          >
            <span className="w-8 h-8 rounded bg-warning-bg text-warning flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4" strokeWidth={1.75} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-ink leading-snug break-words">
                {task.title}
              </p>
              {task.dueDate && (
                <p className="font-mono text-[10px] uppercase tracking-wide text-mute-soft mt-1">
                  Prazo: {formatDateBR(task.dueDate)}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}