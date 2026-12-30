"use client";

import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { StatusCycleButton } from "@/components/domain/StatusCycleButton";
import { PortalFloatingSurface } from "@/components/ui/PortalFloatingSurface";
import { useTaskStatusCatalog } from "@/components/domain/TaskStatusCatalogContext";
import {
  findAdjacentTaskListRow,
  focusAfterStatusLineUnmount,
} from "@/lib/a11y/focus-neighbor";
import {
  focusStatusLineTrigger,
  shouldRestoreFocusOnMenuDismiss,
  shouldRestoreFocusToStatusControl,
} from "@/lib/a11y/status-line-focus-policy";
import { tryRestoreStatusLineFocus } from "@/lib/a11y/status-line-focus-restore";
import {
  createUnmountHandoff,
  discardUnmountHandoffIfUserLeft,
  shouldHandoffFocusOnUnmount,
  STATUS_LINE_HANDOFF_STABLE_MS,
  type StatusLineUnmountHandoff,
} from "@/lib/a11y/status-line-unmount-handoff";
import { changeTaskStatusAction } from "@/lib/actions/tasks";
import type { TaskKind, TaskStatus } from "@/lib/db/queries/tasks";
import { displayStatusFromProp } from "@/lib/tasks/status-line-display-sync";
import { listStatusPickOptions } from "@/lib/tasks/list-status-picks";
import {
  menuKeyAction,
  type MenuDismissReason,
} from "@/lib/tasks/status-line-menu-keyboard";
import { statusLineShowsPickMenu } from "@/lib/tasks/status-line-ui-mode";
import { statusLabel } from "@/lib/tasks/task-status-catalog";
import {
  listStatusCycleErrorMessage,
  resolveStatusAfterCycleAttempt,
} from "@/lib/tasks/tasks-view";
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
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const rowContextRef = useRef<HTMLElement | null>(null);
  const neighborRowRef = useRef<HTMLElement | null>(null);
  const sectionRegionRef = useRef<HTMLElement | null>(null);
  const restoreFocusAfterPendingRef = useRef(false);
  const unmountHandoffRef = useRef<StatusLineUnmountHandoff | null>(null);
  const [displayStatus, setDisplayStatus] = useState<TaskStatus>(currentStatus);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  useEffect(() => {
    setDisplayStatus(displayStatusFromProp(currentStatus));
  }, [currentStatus]);

  const showMenu = statusLineShowsPickMenu(displayStatus, catalog, taskKind);
  const picks = listStatusPickOptions(displayStatus, catalog, taskKind);

  const runFocusRestore = useCallback(
    (activeElement?: Element | null): boolean => {
      const active =
        activeElement ??
        (typeof document !== "undefined" ? document.activeElement : null);
      if (
        !shouldRestoreFocusToStatusControl(
          containerRef.current,
          active,
          menuRef.current,
        )
      ) {
        restoreFocusAfterPendingRef.current = false;
        discardUnmountHandoffIfUserLeft(
          unmountHandoffRef.current,
          containerRef.current,
          menuRef.current,
          active,
        );
        return false;
      }
      const restored = tryRestoreStatusLineFocus({
        container: containerRef.current,
        menuRoot: menuRef.current,
        trigger: triggerRef.current,
        row: rowContextRef.current,
        neighborRow: neighborRowRef.current,
        sectionRegion: sectionRegionRef.current,
        activeElement: active,
      });
      if (restored) {
        restoreFocusAfterPendingRef.current = false;
      }
      return restored;
    },
    [],
  );

  useEffect(() => {
    if (pending || !restoreFocusAfterPendingRef.current) return;
    requestAnimationFrame(() => {
      runFocusRestore();
    });
  }, [pending, showMenu, displayStatus, runFocusRestore]);

  useEffect(() => {
    if (pending) return;
    const handoff = unmountHandoffRef.current;
    const row = rowContextRef.current;
    if (!handoff?.armed || !row?.isConnected) return;
    const timeoutId = window.setTimeout(() => {
      const current = unmountHandoffRef.current;
      if (current?.armed && row.isConnected) {
        current.armed = false;
      }
    }, STATUS_LINE_HANDOFF_STABLE_MS);
    return () => window.clearTimeout(timeoutId);
  }, [pending, currentStatus]);

  useEffect(() => {
    function onFocusIn(e: FocusEvent) {
      const target = e.target instanceof Element ? e.target : null;
      discardUnmountHandoffIfUserLeft(
        unmountHandoffRef.current,
        containerRef.current,
        menuRef.current,
        target,
      );
    }
    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, []);

  useEffect(() => {
    return () => {
      const handoff = unmountHandoffRef.current;
      const container = containerRef.current;
      const menuRoot = menuRef.current;
      if (
        !shouldHandoffFocusOnUnmount(
          handoff,
          container,
          menuRoot,
          document.activeElement,
        )
      ) {
        return;
      }
      focusAfterStatusLineUnmount(
        {
          neighborRow: handoff.neighborRow,
          row: handoff.row,
          sectionRegion: handoff.sectionRegion,
        },
        { preventScroll: true },
      );
      handoff.armed = false;
    };
  }, []);

  const dismissMenu = useCallback(
    (reason: MenuDismissReason) => {
      const active = document.activeElement;
      const menuRoot = menuRef.current;
      const focusInMenu = menuRoot?.contains(active) ?? false;
      const restore =
        reason === "anchor-hidden"
          ? focusInMenu
          : shouldRestoreFocusOnMenuDismiss(
              reason,
              active,
              containerRef.current,
              menuRoot,
            );

      setMenuOpen(false);

      if (!restore) return;

      requestAnimationFrame(() => {
        focusStatusLineTrigger(containerRef.current, triggerRef.current, {
          preventScroll: true,
        });
      });
    },
    [],
  );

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
    const rowEl = containerRef.current?.closest("li, [data-task-row]");
    const row = rowEl instanceof HTMLElement ? rowEl : null;
    rowContextRef.current = row;
    neighborRowRef.current = row ? findAdjacentTaskListRow(row) : null;
    sectionRegionRef.current =
      row?.closest("[data-task-list-region]") instanceof HTMLElement
        ? (row.closest("[data-task-list-region]") as HTMLElement)
        : null;
    unmountHandoffRef.current = createUnmountHandoff({
      row,
      neighborRow: neighborRowRef.current,
    });
    restoreFocusAfterPendingRef.current = true;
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
    unmountHandoffRef.current = null;
    restoreFocusAfterPendingRef.current = true;
    setDisplayStatus(resolveStatusAfterCycleAttempt(previous, next, false));
    setInlineError(
      listStatusCycleErrorMessage(
        taskTitle,
        statusLabel(next, catalog),
        result.error,
      ),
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
    const items = menuRef.current?.querySelectorAll<HTMLButtonElement>(
      '[role="menuitem"]',
    );
    const itemCount = items?.length ?? 0;
    const active = document.activeElement;
    const activeIndex = items
      ? Array.from(items).indexOf(active as HTMLButtonElement)
      : -1;
    const action = menuKeyAction(e.key, activeIndex, itemCount);
    if (action.type === "dismiss") {
      e.preventDefault();
      dismissMenu(action.reason);
      return;
    }
    if (action.type === "move") {
      e.preventDefault();
      focusMenuItem(action.index);
    }
  }

  return (
    <div
      ref={containerRef}
      data-status-line-control
      className="flex flex-col items-center gap-1"
    >
      {showMenu ? (
        <>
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
            onDismiss={dismissMenu}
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
        </>
      ) : (
        <StatusCycleButton
          taskId={taskId}
          taskTitle={taskTitle}
          currentStatus={displayStatus}
          taskKind={taskKind}
          {...(onStatusCommitted ? { onStatusCommitted } : {})}
        />
      )}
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