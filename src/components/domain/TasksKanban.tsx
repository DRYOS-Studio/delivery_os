"use client";

import { AlertTriangle, CalendarClock, CalendarX } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useTaskStatusCatalog } from "@/components/domain/TaskStatusCatalogContext";
import { changeTaskStatusAction } from "@/lib/actions/tasks";
import type { CrossFrenteTaskRow, TaskStatus } from "@/lib/db/queries/tasks";
import { dueBadge, type DueBadge } from "@/lib/tasks/due-badge";
import {
  isDoneColumnKey,
  isDoneStatus,
  isReviewOrDoneStatus,
  statusLabel,
} from "@/lib/tasks/task-status-catalog";
import {
  buildKanbanColumns,
  KANBAN_DONE_WINDOW_DAYS,
  groupTasksForKanban,
  kanbanDoneListHref,
  kanbanMoveErrorMessage,
  taskOpenHref,
} from "@/lib/tasks/tasks-view";
import { cn } from "@/lib/utils/cn";
import { assigneeDisplayName } from "@/lib/utils/task-assignees";

type Props = {
  tasks: CrossFrenteTaskRow[];
  /** Hoje (AAAA-MM-DD, São Paulo) calculado no servidor — evita divergência SSR/cliente. */
  today: string;
  limit: number;
  openTruncated: boolean;
  doneTruncated: boolean;
};

type Notice = { kind: "error" | "ok"; text: string } | null;

const BADGE_CLASS: Record<DueBadge["tone"], string> = {
  critical: "bg-critical-bg text-critical",
  warning: "bg-warning-bg text-warning",
  neutral: "bg-surface text-ink-soft",
  muted: "bg-transparent text-mute-soft border border-dashed border-line",
};

function DueBadgeView({ badge }: { badge: DueBadge }): React.JSX.Element {
  const Icon =
    badge.tone === "critical"
      ? AlertTriangle
      : badge.tone === "muted"
        ? CalendarX
        : CalendarClock;
  return (
    <span
      className={cn(
        "inline-flex max-w-full min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 px-2.5 py-1 rounded-pill font-mono text-xs font-semibold",
        BADGE_CLASS[badge.tone],
      )}
    >
      <span className="inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap">
        <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
        {badge.dateLabel ? <span className="font-bold">{badge.dateLabel}</span> : null}
      </span>
      <span className="min-w-0 break-words whitespace-normal">{badge.label}</span>
    </span>
  );
}

export function TasksKanban({
  tasks,
  today,
  limit,
  openTruncated,
  doneTruncated,
}: Props): React.JSX.Element {
  const catalog = useTaskStatusCatalog();
  const kanbanColumns = buildKanbanColumns(catalog);
  const router = useRouter();
  const searchParams = useSearchParams();
  const [overrides, setOverrides] = useState<Record<string, TaskStatus>>({});
  const [baseTasks, setBaseTasks] = useState(tasks);
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [notice, setNotice] = useState<Notice>(null);
  const [dragging, setDragging] = useState<{ id: string; from: TaskStatus } | null>(null);
  const [dragOver, setDragOver] = useState<TaskStatus | null>(null);

  // Refresh de uma movimentação não cancela o estado otimista de outra
  // ainda aguardando resposta. Só alterações já resolvidas cedem à nova base.
  if (baseTasks !== tasks) {
    setBaseTasks(tasks);
    setOverrides((current) => Object.fromEntries(
      Object.entries(current).filter(([id]) => pending.has(id)),
    ));
  }

  const effective = tasks.map((t) =>
    overrides[t.id] ? { ...t, status: overrides[t.id] as TaskStatus } : t,
  );
  const groups = groupTasksForKanban(effective, catalog);

  async function move(task: CrossFrenteTaskRow, from: TaskStatus, to: TaskStatus) {
    if (from === to || pending.has(task.id)) return;
    setNotice(null);
    setOverrides((o) => ({ ...o, [task.id]: to }));
    setPending((p) => new Set(p).add(task.id));
    let result: Awaited<ReturnType<typeof changeTaskStatusAction>>;
    try {
      result = await changeTaskStatusAction(task.id, to);
    } catch {
      // Falha de rede/servidor fora do ActionResult: não deixa o cartão
      // preso na coluna nova.
      result = {
        ok: false,
        error: "Sem resposta do servidor. Verifique a conexão e tente de novo.",
      };
    }
    setPending((p) => {
      const next = new Set(p);
      next.delete(task.id);
      return next;
    });
    if (result.ok) {
      setNotice({ kind: "ok", text: `“${task.title}” movida para ${statusLabel(to, catalog)}.` });
      router.refresh();
      return;
    }
    setOverrides((o) => ({ ...o, [task.id]: from }));
    setNotice({
      kind: "error",
      text: kanbanMoveErrorMessage(task.title, statusLabel(to, catalog), result.error),
    });
  }

  return (
    <section aria-label="Kanban de tarefas" className="min-w-0">
      <div aria-live="polite" className="min-h-0">
        {notice ? (
          <p
            role={notice.kind === "error" ? "alert" : "status"}
            className={cn(
              "mb-3 rounded border px-3 py-2 text-sm font-body",
              notice.kind === "error"
                ? "border-critical bg-critical-bg text-critical"
                : "border-line bg-surface text-ink-soft",
            )}
          >
            {notice.text}
          </p>
        ) : null}
      </div>

      {openTruncated ? (
        <p className="mb-3 text-xs text-mute font-mono">
          Mostrando as primeiras {limit} tarefas abertas. Refine por
          responsável, cliente, operação ou frente pra ver o resto.
        </p>
      ) : null}

      <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-3 -mx-1 px-1 lg:overflow-visible">
        {kanbanColumns.map((col) => {
          const items = groups[col.status] ?? [];
          // O corte das abertas é global, não diz qual coluna tem mais linhas.
          const truncated = isDoneColumnKey(col.status, catalog) && doneTruncated;
          const canDrop = dragging !== null && dragging.from !== col.status;
          return (
            <div
              key={col.status}
              onDragOver={(e) => {
                if (!canDrop) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (dragOver !== col.status) setDragOver(col.status);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setDragOver((s) => (s === col.status ? null : s));
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(null);
                const d = dragging;
                setDragging(null);
                if (!d || d.from === col.status) return;
                const task = effective.find((t) => t.id === d.id);
                if (task) void move(task, d.from, col.status);
              }}
              className={cn(
                "min-w-0 shrink-0 snap-start w-[min(85vw,20rem)] lg:w-auto lg:flex-1",
                "flex flex-col bg-surface/60 border border-line rounded p-2 transition-colors",
                dragOver === col.status && "border-line-strong bg-sage-bg",
              )}
            >
              <header className="flex items-center justify-between px-1 pb-2">
                <h2 className="font-mono text-xs uppercase tracking-wide text-ink-soft">
                  {col.label}
                </h2>
                <span className="font-mono text-[11px] text-mute bg-card border border-line rounded-pill px-2">
                  {items.length}
                  {truncated ? "+" : ""}
                </span>
              </header>

              {isDoneColumnKey(col.status, catalog) ? (
                <p className="px-1 pb-2 text-[11px] text-mute font-mono">
                  Últimos {KANBAN_DONE_WINDOW_DAYS} dias ·{" "}
                  {doneTruncated ? (
                    <>Mostrando as primeiras {limit} tarefas concluídas. </>
                  ) : null}
                  <Link
                    href={kanbanDoneListHref(searchParams.toString())}
                    className="underline hover:text-ink"
                  >
                    ver todas
                  </Link>
                </p>
              ) : null}

              <ul className="flex min-w-0 flex-col gap-2 min-h-16">
                {items.length === 0 ? (
                  <li className="px-1 py-4 text-center text-xs text-mute-soft font-body">
                    Nada aqui.
                  </li>
                ) : (
                  items.map((t) => (
                    <KanbanCard
                      key={t.id}
                      task={t}
                      catalog={catalog}
                      currentQuery={searchParams.toString()}
                      today={today}
                      busy={pending.has(t.id)}
                      dragging={dragging?.id === t.id}
                      onDragStart={() => setDragging({ id: t.id, from: t.status })}
                      onDragEnd={() => {
                        setDragging(null);
                        setDragOver(null);
                      }}
                      onMove={(to) => void move(t, t.status, to)}
                    />
                  ))
                )}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function KanbanCard({
  task,
  catalog,
  currentQuery,
  today,
  busy,
  dragging,
  onDragStart,
  onDragEnd,
  onMove,
}: {
  task: CrossFrenteTaskRow;
  catalog: ReturnType<typeof useTaskStatusCatalog>;
  currentQuery: string;
  today: string;
  busy: boolean;
  dragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onMove: (to: TaskStatus) => void;
}): React.JSX.Element {
  const kanbanColumns = buildKanbanColumns(catalog);
  const badge = dueBadge(task.dueDate, task.status, today, catalog);
  const tags = task.tags ?? [];
  // Design entra/sai de revisão e conclui só pela bancada (o banco também recusa).
  const designLocked = task.taskKind === "design";
  const moveDisabled = busy || (designLocked && isReviewOrDoneStatus(task.status, catalog));
  return (
    <li
      draggable={!moveDisabled}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", task.id);
        e.dataTransfer.effectAllowed = "move";
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      aria-busy={busy || undefined}
      className={cn(
        "relative min-w-0 bg-card border border-line rounded shadow-sm p-3 flex flex-col gap-2 cursor-grab active:cursor-grabbing",
        badge.tone === "critical" && "border-l-4 border-l-critical",
        badge.tone === "warning" && "border-l-4 border-l-warning",
        (busy || dragging) && "opacity-60",
      )}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <DueBadgeView badge={badge} />
        {task.taskKind === "design" ? (
          <span className="inline-flex px-2 py-0.5 rounded-pill bg-sage-bg text-sage-deep font-mono text-[10px] font-medium">
            Design
          </span>
        ) : null}
      </div>

      <Link
        href={taskOpenHref(task, currentQuery)}
        scroll={task.taskKind !== "design"}
        className={cn(
          "font-body font-medium text-sm leading-snug hover:underline break-words",
          isDoneStatus(task.status, catalog) ? "text-mute" : "text-ink",
        )}
      >
        {task.title}
      </Link>

      <p className="font-mono text-[10px] text-mute-soft break-words">
        {task.clientName} · {task.operationName}
      </p>

      <p className="font-mono text-[10px] text-mute break-words">
        {task.assignees.length > 0
          ? task.assignees.map(assigneeDisplayName).join(", ")
          : "Sem responsável"}
      </p>

      {tags.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex px-2 py-0.5 rounded-pill bg-surface text-mute font-mono text-[10px]"
            >
              {tag}
            </span>
          ))}
        </div>
      ) : null}

      <div className="pt-1 border-t border-line">
        {/* aria-label em vez de <span sr-only>: o span absoluto escapava do
            overflow-x das colunas e alargava a página no celular. */}
        <select
          aria-label={`Mover “${task.title}” para…`}
          value=""
          disabled={moveDisabled}
          onChange={(e) => {
            const to = e.target.value as TaskStatus;
            if (to) onMove(to);
          }}
          className="w-full min-w-0 max-w-full bg-card border border-line rounded px-2 py-1.5 text-xs font-body text-ink-soft focus:outline-none focus:border-line-strong disabled:opacity-50"
        >
          <option value="" disabled>
            {busy ? "Movendo…" : moveDisabled ? "Pela bancada de design" : "Mover para…"}
          </option>
          {kanbanColumns
            .filter(
              (c) =>
                c.status !== task.status &&
                !(designLocked && isReviewOrDoneStatus(c.status, catalog)),
            )
            .map((c) => (
            <option key={c.status} value={c.status}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
    </li>
  );
}
