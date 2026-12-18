"use client";

import { AlertOctagon, CheckSquare, CircleDashed, Square } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTaskStatusCatalog } from "@/components/domain/TaskStatusCatalogContext";
import { changeTaskStatusAction } from "@/lib/actions/tasks";
import type { TaskKind, TaskStatus } from "@/lib/db/queries/tasks";
import { nextCycleStatus } from "@/lib/tasks/status-cycle";
import { statusLabel } from "@/lib/tasks/task-status-catalog";

export function StatusCycleButton({
  taskId,
  currentStatus,
  taskKind = "general",
}: {
  taskId: string;
  currentStatus: TaskStatus;
  taskKind?: TaskKind;
}): React.JSX.Element {
  const catalog = useTaskStatusCatalog();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const next = nextCycleStatus(currentStatus, catalog, taskKind);
  const currentLabel = statusLabel(currentStatus, catalog);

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

  const waiting =
    catalog.find((c) => c.key === currentStatus)?.semanticCategory === "waiting";

  const title =
    next !== null
      ? `${currentLabel} → ${statusLabel(next, catalog)}`
      : waiting
        ? `${currentLabel} — edite a tarefa pra mudar`
        : taskKind === "design"
          ? `${currentLabel} — revisão e conclusão pela bancada de design`
          : `${currentLabel} — edite a tarefa pra mudar`;

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy || next === null}
      title={title}
      className={`inline-flex items-center justify-center w-6 h-6 ${color} ${cursor} disabled:opacity-50 transition-colors`}
      aria-label={`Status: ${currentLabel}`}
    >
      <Icon className="w-5 h-5" strokeWidth={1.75} />
    </button>
  );
}
