"use client";

import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { StatusCycleButton } from "@/components/domain/StatusCycleButton";
import { PortalFloatingSurface } from "@/components/ui/PortalFloatingSurface";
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
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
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

  const closeMenu = useCallback(() => {
    setMenuOpen(false);
    triggerRef.current?.focus();
  }, []);

  const focusMenuItem = useCallback((index: number) => {
    const items = menuRef.current?.querySelectorAll<HTMLButtonElement>(
      '[role="menuitem"]',
    );
    items?.[index]?.focus();
  }, []);

  useEffect(() => {
    if (menuOpen) {
      requestAnimationFrame(() => focusMenuItem(0));
    }
  }, [menuOpen, focusMenuItem]);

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
    triggerRef.current?.focus();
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

  function onTriggerKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setMenuOpen((v) => !v);
    }
    if (e.key === "ArrowDown" && !menuOpen) {
      e.preventDefault();
      setMenuOpen(true);
    }
  }

  function onMenuKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      closeMenu();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = menuRef.current?.querySelectorAll<HTMLButtonElement>(
      '[role="menuitem"]',
    );
    if (!items?.length) return;
    e.preventDefault();
    const active = document.activeElement;
    let idx = Array.from(items).indexOf(active as HTMLButtonElement);
    if (idx < 0) idx = 0;
    else if (e.key === "ArrowDown") idx = Math.min(idx + 1, items.length - 1);
    else idx = Math.max(idx - 1, 0);
    focusMenuItem(idx);
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <button
        ref={triggerRef}
        type="button"
        id={`${menuId}-trigger`}
        disabled={pending}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-controls={`${menuId}-menu`}
        onClick={() => setMenuOpen((v) => !v)}
        onKeyDown={onTriggerKeyDown}
        title={`${currentLabel} — escolher status`}
        className={cn(
          "inline-flex items-center justify-center gap-0.5 w-7 h-7 text-mute hover:text-ink transition-colors",
          pending && "opacity-60",
        )}
      >
        <span className="sr-only">Status: {currentLabel}</span>
        <ChevronDown className="w-5 h-5" strokeWidth={1.75} aria-hidden />
      </button>
      <PortalFloatingSurface
        open={menuOpen}
        anchorRef={triggerRef}
        onDismiss={closeMenu}
        className="rounded py-1 text-left"
      >
        <ul
          ref={menuRef}
          id={`${menuId}-menu`}
          role="menu"
          aria-labelledby={`${menuId}-trigger`}
          onKeyDown={onMenuKeyDown}
          className="w-max max-w-[calc(100vw-16px)] whitespace-nowrap py-0"
        >
          {picks.map((opt) => (
            <li key={opt.key} role="none">
              <button
                type="button"
                role="menuitem"
                className="block w-full px-3 py-1.5 text-sm text-ink-soft hover:bg-surface text-left whitespace-nowrap"
                onClick={() => void pickStatus(opt.key)}
              >
                {opt.label}
              </button>
            </li>
          ))}
        </ul>
      </PortalFloatingSurface>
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