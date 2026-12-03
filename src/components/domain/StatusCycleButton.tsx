"use client";

import { AlertOctagon, CheckSquare, CircleDashed, Square } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { changeTaskStatusAction } from "@/lib/actions/tasks";
import type { TaskKind, TaskStatus } from "@/lib/db/queries/tasks";
import { nextCycleStatus } from "@/lib/tasks/status-cycle";

const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "A fazer",
  doing: "Em andamento",
  done: "Concluída",
  blocked: "Bloqueada",
  review: "Em revisão",
};

export function StatusCycleButton({
  taskId,
  currentStatus,
  taskKind = "general",
}: {
  taskId: string;
  currentStatus: TaskStatus;
  taskKind?: TaskKind;
}): React.JSX.Element {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const next = nextCycleStatus(currentStatus, taskKind);

  async function handleClick() {
    if (next === null) return;
    setBusy(true);
    const result = await changeTaskStatusAction(taskId, next);
    if (result.ok) {
      router.refresh();
    } else {
      window.alert(`Erro: ${result.error}`);
    }
    setBusy(false);
  }

  const Icon =
    currentStatus === "done"
      ? CheckSquare
      : currentStatus === "doing"
        ? CircleDashed
        : currentStatus === "blocked"
          ? AlertOctagon
          : Square;

  const color =
    currentStatus === "done"
      ? "text-sage-deep"
      : currentStatus === "doing"
        ? "text-oak"
        : currentStatus === "blocked"
          ? "text-warning"
          : "text-mute";

  const cursor = next === null ? "cursor-default" : "cursor-pointer";

  const title =
    next !== null
      ? `${STATUS_LABEL[currentStatus]} → ${STATUS_LABEL[next]}`
      : currentStatus === "blocked"
        ? "Bloqueada — edite a tarefa pra mudar"
        : taskKind === "design"
          ? `${STATUS_LABEL[currentStatus]} — revisão e conclusão pela bancada de design`
          : `${STATUS_LABEL[currentStatus]} — edite a tarefa pra mudar`;

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy || next === null}
      title={title}
      className={`inline-flex items-center justify-center w-6 h-6 ${color} ${cursor} disabled:opacity-50 transition-colors`}
      aria-label={`Status: ${STATUS_LABEL[currentStatus]}`}
    >
      <Icon className="w-5 h-5" strokeWidth={1.75} />
    </button>
  );
}
