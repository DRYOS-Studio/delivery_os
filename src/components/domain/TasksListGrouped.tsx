"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { Fragment, useState } from "react";
import { MyTaskListItem } from "@/components/domain/MyTaskListItem";
import type { HomeQueueSections } from "@/lib/home/home-queue";
import {
  childTasksInList,
  topLevelTasksInList,
} from "@/lib/tasks/task-list-grouping";
import type { CrossFrenteTaskRow } from "@/lib/db/queries/tasks";
import type { TaskListFilter } from "@/lib/db/queries/tasks";

type BandProps = {
  subtaskTotals: Record<string, { done: number; total: number }>;
  stalledLabelByTaskId: Record<string, string>;
  showAssignee: boolean;
  currentQuery: string;
  showStalled: boolean;
  today: string;
  resolveOpenHref?: (task: { id: string }) => string;
};

type Props = Omit<BandProps, "showStalled"> & {
  filter: TaskListFilter;
  executionTasks: CrossFrenteTaskRow[];
  executionSections: HomeQueueSections | null;
  waitingClientTasks: CrossFrenteTaskRow[];
  expandWaitingClient: boolean;
  inlineCreateSlot?: React.ReactNode;
};

function TaskGroupList({
  tasks,
  showStalled,
  ...props
}: BandProps & { tasks: CrossFrenteTaskRow[] }) {
  const top = topLevelTasksInList(tasks);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  return (
    <>
      {top.map((t) => {
        const kids = childTasksInList(tasks, t.id);
        const hasChildren = kids.length > 0;
        const totals = props.subtaskTotals[t.id];
        const subtasks = totals && totals.total > 0 ? totals : undefined;
        const isExpanded = expanded[t.id] ?? false;
        return (
          <Fragment key={t.id}>
            <li className="flex items-start gap-1 border-b border-line last:border-b-0">
              <div className="pl-2 pt-3.5 shrink-0">
                {hasChildren ? (
                  <button
                    type="button"
                    onClick={() =>
                      setExpanded((prev) => ({ ...prev, [t.id]: !isExpanded }))
                    }
                    className="text-mute hover:text-ink p-0.5 rounded"
                    aria-expanded={isExpanded}
                    aria-label={
                      isExpanded ? "Recolher subtarefas" : "Expandir subtarefas"
                    }
                  >
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
                    ) : (
                      <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
                    )}
                  </button>
                ) : (
                  <span className="w-5 inline-block" aria-hidden />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <MyTaskListItem
                  task={t}
                  showAssignee={props.showAssignee}
                  currentQuery={props.currentQuery}
                  {...(props.resolveOpenHref
                    ? { resolveOpenHref: props.resolveOpenHref }
                    : {})}
                  today={props.today}
                  {...(subtasks ? { subtasks } : {})}
                  {...(showStalled && props.stalledLabelByTaskId[t.id]
                    ? { stalledLabel: props.stalledLabelByTaskId[t.id] }
                    : {})}
                  asListItem={false}
                />
              </div>
            </li>
            {isExpanded &&
              kids.map((c) => (
                <MyTaskListItem
                  key={c.id}
                  task={c}
                  showAssignee={props.showAssignee}
                  currentQuery={props.currentQuery}
                  {...(props.resolveOpenHref
                    ? { resolveOpenHref: props.resolveOpenHref }
                    : {})}
                  today={props.today}
                  isSubtask
                />
              ))}
          </Fragment>
        );
      })}
    </>
  );
}

function SectionHeader({ label, count }: { label: string; count: number }) {
  return (
    <li className="px-4 py-2 bg-surface/60 border-b border-line font-mono text-[10px] uppercase tracking-wide text-mute">
      {label} ({count})
    </li>
  );
}

export function TasksListGrouped({
  filter,
  executionTasks,
  executionSections,
  waitingClientTasks,
  expandWaitingClient,
  inlineCreateSlot,
  ...bandProps
}: Props): React.JSX.Element {
  const [waitingOpen, setWaitingOpen] = useState(expandWaitingClient);

  const executionBand = (
    <TaskGroupList
      tasks={executionTasks}
      {...bandProps}
      showStalled={false}
    />
  );

  const sectionedExecution =
    filter === "open" && executionSections ? (
      <>
        {executionSections.overdue.length > 0 ? (
          <>
            <SectionHeader label="Atrasadas" count={executionSections.overdue.length} />
            <TaskGroupList
              tasks={executionSections.overdue}
              {...bandProps}
              showStalled={false}
            />
          </>
        ) : null}
        {executionSections.today.length > 0 ? (
          <>
            <SectionHeader label="Hoje" count={executionSections.today.length} />
            <TaskGroupList
              tasks={executionSections.today}
              {...bandProps}
              showStalled={false}
            />
          </>
        ) : null}
        {executionSections.inProgress.length > 0 ? (
          <>
            <SectionHeader
              label="Próximas / sem prazo"
              count={executionSections.inProgress.length}
            />
            <TaskGroupList
              tasks={executionSections.inProgress}
              {...bandProps}
              showStalled={false}
            />
          </>
        ) : null}
      </>
    ) : (
      executionBand
    );

  return (
    <>
      {inlineCreateSlot}
      {sectionedExecution}
      {waitingClientTasks.length > 0 ? (
        <>
          <li className="border-b border-line">
            <button
              type="button"
              onClick={() => setWaitingOpen((v) => !v)}
              className="w-full flex items-center justify-between gap-2 px-4 py-2 bg-surface/60 font-mono text-[10px] uppercase tracking-wide text-mute hover:text-ink text-left"
              aria-expanded={waitingOpen}
            >
              <span>Aguardando cliente ({waitingClientTasks.length})</span>
              {waitingOpen ? (
                <ChevronDown className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              ) : (
                <ChevronRight className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              )}
            </button>
          </li>
          {waitingOpen ? (
            <TaskGroupList
              tasks={waitingClientTasks}
              {...bandProps}
              showStalled
            />
          ) : null}
        </>
      ) : null}
    </>
  );
}