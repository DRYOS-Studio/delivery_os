import Link from "next/link";
import { MyTaskListItem } from "@/components/domain/MyTaskListItem";
import type { CrossFrenteTaskRow } from "@/lib/db/queries/tasks";
import { topLevelTasksInList } from "@/lib/tasks/task-list-grouping";

type Props = {
  tasks: CrossFrenteTaskRow[];
  totalCount: number;
  stalledLabelByTaskId: Record<string, string>;
  today: string;
  isAdmin: boolean;
};

export function HomeWaitingClient({
  tasks,
  totalCount,
  stalledLabelByTaskId,
  today,
  isAdmin,
}: Props) {
  if (totalCount === 0) {
    return null;
  }

  const visible = topLevelTasksInList(tasks);

  return (
    <section className="mb-8">
      <div className="flex items-baseline justify-between gap-3 mb-4">
        <h2 className="font-display text-lg text-ink font-semibold">
          Aguardando cliente ({totalCount})
        </h2>
        <Link
          href={
            isAdmin
              ? "/tasks?filter=open&waiting=open&assignee=all&filters=open"
              : "/tasks?filter=open&waiting=open&filters=open"
          }
          className="font-mono text-xs text-oak hover:underline shrink-0"
        >
          Ver em Tarefas
        </Link>
      </div>
      <div className="bg-card border border-line rounded shadow-sm overflow-hidden">
        <ul>
          {visible.map((t) => {
            const stalledLabel = stalledLabelByTaskId[t.id];
            return (
              <MyTaskListItem
                key={t.id}
                task={t}
                asListItem
                today={today}
                {...(stalledLabel ? { stalledLabel } : {})}
              />
            );
          })}
        </ul>
      </div>
    </section>
  );
}