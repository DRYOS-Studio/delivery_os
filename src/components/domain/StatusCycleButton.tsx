"use client";

import { AlertOctagon, CheckSquare, CircleDashed, Square } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useTaskStatusCatalog } from "@/components/domain/TaskStatusCatalogContext";
import { changeTaskStatusAction } from "@/lib/actions/tasks";
import type { TaskKind, TaskStatus } from "@/lib/db/queries/tasks";
import { nextCycleStatus } from "@/lib/tasks/status-cycle";
import { statusLabel } from "@/lib/tasks/task-status-catalog";
import {
  listStatusCycleErrorMessage,
  resolveStatusAfterCycleAttempt,
} from "@/lib/tasks/tasks-view";
import { cn } from "@/lib/utils/cn";

export function StatusCycleButton({
  taskId,
  taskTitle,
  currentStatus,
  taskKind = "general",
  onStatusCommitted,
}: {
  taskId: string;
  taskTitle: string;
  currentStatus: TaskStatus;
  taskKind?: TaskKind;
  /** Chamado após o servidor aceitar o novo status (ex.: sincronizar painel). */
  onStatusCommitted?: (next: TaskStatus) => void;
}): React.JSX.Element {
  const catalog = useTaskStatusCatalog();
  const router = useRouter();
  const [displayStatus, setDisplayStatus] = useState<TaskStatus>(currentStatus);
  const [pending, setPending] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  useEffect(() => {
    if (!pending) setDisplayStatus(currentStatus);
  }, [currentStatus, pending]);

  const next = nextCycleStatus(displayStatus, catalog, taskKind);
  const currentLabel = statusLabel(displayStatus, catalog);

  async function handleClick() {
    if (next === null || pending) return;
    const previous = displayStatus;
    setInlineError(null);
    setDisplayStatus(next);
    setPending(true);
    let result: Awaited<ReturnType<typeof changeTaskStatusAction>>;
    try {
      result = await changeTaskStatusAction(taskId, next);
    } catch {
      result = {
        ok: false,
        error: "Sem resposta do servidor. Verifique a conexão e tente de novo.",
      };
    }
    setPending(false);
    if (result.ok) {
      onStatusCommitted?.(next);
      router.refresh();
      return;
    }
    const rolledBack = resolveStatusAfterCycleAttempt(previous, next, false);
    setDisplayStatus(rolledBack);
    setInlineError(
      listStatusCycleErrorMessage(
        taskTitle,
        statusLabel(next, catalog),
        result.error,
      ),
    );
  }

  const Icon =
    displayStatus === "done"
      ? CheckSquare
      : displayStatus === "doing"
        ? CircleDashed
        : displayStatus === "blocked"
          ? AlertOctagon
          : Square;

  const color =
    displayStatus === "done"
      ? "text-sage-deep"
      : displayStatus === "doing"
        ? "text-oak"
        : displayStatus === "blocked"
          ? "text-warning"
          : "text-mute";

  const cursor = next === null ? "cursor-default" : "cursor-pointer";

  const waiting =
    catalog.find((c) => c.key === displayStatus)?.semanticCategory === "waiting";

  const title =
    next !== null
      ? `${currentLabel} → ${statusLabel(next, catalog)}`
      : waiting
        ? `${currentLabel} — edite a tarefa pra mudar`
        : taskKind === "design"
          ? `${currentLabel} — revisão e conclusão pela bancada de design`
          : `${currentLabel} — edite a tarefa pra mudar`;

  return (
    <div className="flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={handleClick}
        disabled={pending || next === null}
        title={title}
        className={cn(
          `inline-flex items-center justify-center w-6 h-6 ${color} ${cursor} disabled:opacity-50 transition-colors`,
          pending && "opacity-70",
        )}
        aria-label={`Status: ${currentLabel}`}
      >
        <Icon className="w-5 h-5" strokeWidth={1.75} />
      </button>
      {inlineError ? (
        <p
          role="alert"
          className="w-44 text-[10px] leading-snug text-critical font-body text-center"
        >
          {inlineError}
        </p>
      ) : null}
    </div>
  );
}