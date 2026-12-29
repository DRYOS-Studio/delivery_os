import { latestWaitingClientStatusEvents } from "@/lib/db/queries/activity";
import {
  getSubtaskTotalsByParentIds,
  type CrossFrenteTaskRow,
  type TaskListFilter,
} from "@/lib/db/queries/tasks";
import {
  parentIdsForSubtaskTotals,
  splitWaitingClientBand,
} from "@/lib/tasks/task-list-grouping";
import {
  latestWaitingClientSinceFromEvents,
  mergeWaitingClientSince,
  sortByStalledDaysDesc,
  stalledDaysSince,
  stalledLabel,
} from "@/lib/tasks/waiting-client-stalled";

export type TasksListPresentation = {
  subtaskTotals: Record<string, { done: number; total: number }>;
  stalledLabelByTaskId: Record<string, string>;
  executionTasks: CrossFrenteTaskRow[];
  waitingClientTasks: CrossFrenteTaskRow[];
};

/** Home: sem totais de subtarefa; eventos de stalled em paralelo com a partição. */
export async function buildHomeTasksListPresentation(
  tasks: CrossFrenteTaskRow[],
  filter: TaskListFilter,
  todayYmd: string,
): Promise<Omit<TasksListPresentation, "subtaskTotals">> {
  const { waitingClient, execution } = splitWaitingClientBand(tasks, filter);

  if (waitingClient.length === 0) {
    return {
      stalledLabelByTaskId: {},
      executionTasks: execution,
      waitingClientTasks: [],
    };
  }

  const waitingIds = waitingClient.map((t) => t.id);
  const eventsPromise = latestWaitingClientStatusEvents(waitingIds);

  const events = await eventsPromise;
  const fromEvents = latestWaitingClientSinceFromEvents(
    events.map((e) => ({
      subjectId: e.subjectId,
      createdAt: e.createdAt,
      newValue: e.newValue,
    })),
  );
  const fallback = Object.fromEntries(
    waitingClient.map((t) => [t.id, t.createdAt]),
  );
  const sinceById = mergeWaitingClientSince(waitingIds, fromEvents, fallback);

  const stalledLabelByTaskId: Record<string, string> = {};
  for (const id of waitingIds) {
    const days = stalledDaysSince(sinceById[id]!, todayYmd);
    stalledLabelByTaskId[id] = stalledLabel(days);
  }

  const waitingClientTasks = sortByStalledDaysDesc(
    waitingClient,
    sinceById,
    todayYmd,
  );

  return {
    stalledLabelByTaskId,
    executionTasks: execution,
    waitingClientTasks,
  };
}

export async function buildHomeWaitingClientPresentation(
  waitingClient: CrossFrenteTaskRow[],
  todayYmd: string,
): Promise<Pick<TasksListPresentation, "waitingClientTasks" | "stalledLabelByTaskId">> {
  if (waitingClient.length === 0) {
    return { waitingClientTasks: [], stalledLabelByTaskId: {} };
  }
  const waitingIds = waitingClient.map((t) => t.id);
  const events = await latestWaitingClientStatusEvents(waitingIds);
  const fromEvents = latestWaitingClientSinceFromEvents(
    events.map((e) => ({
      subjectId: e.subjectId,
      createdAt: e.createdAt,
      newValue: e.newValue,
    })),
  );
  const fallback = Object.fromEntries(
    waitingClient.map((t) => [t.id, t.createdAt]),
  );
  const sinceById = mergeWaitingClientSince(waitingIds, fromEvents, fallback);
  const stalledLabelByTaskId: Record<string, string> = {};
  for (const id of waitingIds) {
    const days = stalledDaysSince(sinceById[id]!, todayYmd);
    stalledLabelByTaskId[id] = stalledLabel(days);
  }
  return {
    waitingClientTasks: sortByStalledDaysDesc(
      waitingClient,
      sinceById,
      todayYmd,
    ),
    stalledLabelByTaskId,
  };
}

export async function buildTasksListPresentation(
  tasks: CrossFrenteTaskRow[],
  filter: TaskListFilter,
  todayYmd: string,
): Promise<TasksListPresentation> {
  const parentIds = parentIdsForSubtaskTotals(tasks);
  const subtaskTotals =
    parentIds.length > 0
      ? await getSubtaskTotalsByParentIds(parentIds)
      : {};

  const { waitingClient, execution } = splitWaitingClientBand(tasks, filter);
  const stalledLabelByTaskId: Record<string, string> = {};

  if (waitingClient.length === 0) {
    return {
      subtaskTotals,
      stalledLabelByTaskId,
      executionTasks: execution,
      waitingClientTasks: [],
    };
  }

  const waitingIds = waitingClient.map((t) => t.id);
  const events = await latestWaitingClientStatusEvents(waitingIds);
  const fromEvents = latestWaitingClientSinceFromEvents(
    events.map((e) => ({
      subjectId: e.subjectId,
      createdAt: e.createdAt,
      newValue: e.newValue,
    })),
  );
  const fallback = Object.fromEntries(
    waitingClient.map((t) => [t.id, t.createdAt]),
  );
  const sinceById = mergeWaitingClientSince(waitingIds, fromEvents, fallback);

  for (const id of waitingIds) {
    const days = stalledDaysSince(sinceById[id]!, todayYmd);
    stalledLabelByTaskId[id] = stalledLabel(days);
  }

  const waitingClientTasks = sortByStalledDaysDesc(
    waitingClient,
    sinceById,
    todayYmd,
  );

  return {
    subtaskTotals,
    stalledLabelByTaskId,
    executionTasks: execution,
    waitingClientTasks,
  };
}