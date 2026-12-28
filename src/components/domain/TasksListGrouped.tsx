"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { Fragment, useState } from "react";
import { MyTaskListItem } from "@/components/domain/MyTaskListItem";
import {
  childTasksInList,
  topLevelTasksInList,
} from "@/lib/tasks/task-list-grouping";
import type { CrossFrenteTaskRow } from "@/lib/db/queries/tasks";

type BandProps = {
  subtaskTotals: Record<string, { done: number; total: number }>;
  stalledLabelByTaskId: Record<string, string>;
  showAssignee: boolean;
  currentQuery: string;
  showStalled: boolean;
};

type Props = Omit<BandProps, "showStalled"> & {
  executionTasks: CrossFrenteTaskRow[];
  waitingClientTasks: CrossFrenteTaskRow[];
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
                  isSubtask
                />
              ))}
          </Fragment>
        );
      })}
    </>
  );
}

export function TasksListGrouped({
  executionTasks,
  waitingClientTasks,
  inlineCreateSlot,
  ...bandProps
}: Props): React.JSX.Element {
  return (
    <>
      {inlineCreateSlot}
      {waitingClientTasks.length > 0 && (
        <>
          <li className="px-4 py-2 bg-surface/60 border-b border-line font-mono text-[10px] uppercase tracking-wide text-mute">
            Aguardando cliente ({waitingClientTasks.length})
          </li>
          <TaskGroupList
            tasks={waitingClientTasks}
            {...bandProps}
            showStalled
          />
        </>
      )}
      <TaskGroupList tasks={executionTasks} {...bandProps} showStalled={false} />
    </>
  );
}