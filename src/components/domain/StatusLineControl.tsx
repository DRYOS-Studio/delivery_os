"use client";

import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { StatusCycleButton } from "@/components/domain/StatusCycleButton";
import { useTaskStatusCatalog } from "@/components/domain/TaskStatusCatalogContext";
import { changeTaskStatusAction } from "@/lib/actions/tasks";
import type { TaskKind, TaskStatus } from "@/lib/db/queries/tasks";
import { listStatusPickOptions } from "@/lib/tasks/list-status-picks";
import { statusLabel } from "@/lib/tasks/task-status-catalog";
import {
  listStatusCycleErrorMessage,
  resolveStatusAfterCycleAttempt,
} from "@/lib/tasks/tasks-view";
import { nextCycleStatus } from "@/lib/tasks/status-cycle";
import { cn } from "@/lib/utils/cn";

type Props = {
  taskId: string;
  taskTitle: string;
  currentStatus: TaskStatus;
  taskKind?: TaskKind;
  onStatusCommitted?: (next: TaskStatus) => void;
};

export function StatusLineControl({
  taskId,
  taskTitle,
  currentStatus,
  taskKind = "general",
  onStatusCommitted,
}: Props): React.JSX.Element {
  const catalog = useTaskStatusCatalog();
  const router = useRouter();
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [displayStatus, setDisplayStatus] = useState<TaskStatus>(currentStatus);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  useEffect(() => {
    if (!pending) setDisplayStatus(currentStatus);
  }, [currentStatus, pending]);

  const cycleNext = nextCycleStatus(displayStatus, catalog, taskKind);
  const picks = listStatusPickOptions(displayStatus, catalog, taskKind);
  const showMenu = cycleNext === null && picks.length > 0;

  useEffect(() => {
    if (!menuOpen) return;
    function onPointer(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  async function pickStatus(next: TaskStatus) {
    if (pending) return;
    setMenuOpen(false);
    setInlineError(null);
    const previous = displayStatus;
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
    setDisplayStatus(resolveStatusAfterCycleAttempt(previous, next, false));
    setInlineError(
      listStatusCycleErrorMessage(
        taskTitle,
        statusLabel(next, catalog),
        result.error,
      ),
    );
  }

  if (!showMenu) {
    return (
      <StatusCycleButton
        taskId={taskId}
        taskTitle={taskTitle}
        currentStatus={currentStatus}
        taskKind={taskKind}
        {...(onStatusCommitted ? { onStatusCommitted } : {})}
      />
    );
  }

  const currentLabel = statusLabel(displayStatus, catalog);

  return (
    <div ref={rootRef} className="relative flex flex-col items-center gap-1">
      <button
        type="button"
        id={`${menuId}-trigger`}
        disabled={pending}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-controls={`${menuId}-menu`}
        onClick={() => setMenuOpen((v) => !v)}
        title={`${currentLabel} — escolher status`}
        className={cn(
          "inline-flex items-center justify-center gap-0.5 w-7 h-7 text-mute hover:text-ink transition-colors",
          pending && "opacity-60",
        )}
      >
        <span className="sr-only">Status: {currentLabel}</span>
        <ChevronDown className="w-5 h-5" strokeWidth={1.75} aria-hidden />
      </button>
      {menuOpen ? (
        <ul
          id={`${menuId}-menu`}
          role="menu"
          aria-labelledby={`${menuId}-trigger`}
          className="absolute top-full z-20 mt-1 min-w-[11rem] max-w-[16rem] rounded border border-line bg-card shadow-md py-1 text-left"
        >
          {picks.map((opt) => (
            <li key={opt.key} role="none">
              <button
                type="button"
                role="menuitem"
                className="w-full px-3 py-1.5 text-sm text-ink-soft hover:bg-surface text-left"
                onClick={() => void pickStatus(opt.key)}
              >
                {opt.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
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