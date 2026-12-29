import type { OperationTaskCounts } from "@/lib/operations/operation-open-task-counts";

export function OperationOpenTasksCell({
  counts,
  failed,
}: {
  counts?: OperationTaskCounts;
  failed?: boolean;
}) {
  if (failed) {
    return (
      <span className="font-mono text-xs text-mute-soft" title="Contagem indisponível">
        —
      </span>
    );
  }

  if (!counts) {
    return <span className="font-mono text-xs text-mute">…</span>;
  }

  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className="font-mono text-xs text-ink">{counts.open}</span>
      {counts.overdue > 0 && (
        <Secondary title="Tarefas atrasadas">
          {counts.overdue} {counts.overdue === 1 ? "atrasada" : "atrasadas"}
        </Secondary>
      )}
      {counts.blocked > 0 && (
        <Secondary title="Tarefas bloqueadas">
          {counts.blocked}{" "}
          {counts.blocked === 1 ? "bloqueada" : "bloqueadas"}
        </Secondary>
      )}
      {counts.waitingClient > 0 && (
        <Secondary title="Aguardando cliente">
          {counts.waitingClient} aguardando cliente
        </Secondary>
      )}
    </div>
  );
}

function Secondary({
  children,
  title,
}: {
  children: React.ReactNode;
  title: string;
}) {
  return (
    <span className="font-mono text-[10px] text-mute" title={title}>
      {children}
    </span>
  );
}