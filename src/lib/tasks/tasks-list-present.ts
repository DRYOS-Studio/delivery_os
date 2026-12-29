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
  splitHomeExecutionQueue,
  type HomeQueueSections,
} from "@/lib/home/home-queue";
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
  /** Só na aba abertas: fila executável por urgência. */
  executionSections: HomeQueueSections | null;
};

/** Home: sem totais de subtarefa; eventos de stalled em paralelo com a partição. */
export async function buildHomeTasksListPresentation(
  tasks: CrossFrenteTaskRow[],
  filter: TaskListFilter,
  todayYmd: string,
): Promise<
  Omit<TasksListPresentation, "subtaskTotals" | "executionSections">
> {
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
  const { waitingClient, execution } = splitWaitingClientBand(tasks, filter);
  const stalledLabelByTaskId: Record<string, string> = {};
  const parentIds = parentIdsForSubtaskTotals(tasks);
  const waitingIds = waitingClient.map((t) => t.id);

  const [subtaskTotals, events] = await Promise.all([
    parentIds.length > 0
      ? getSubtaskTotalsByParentIds(parentIds)
      : Promise.resolve({} as Record<string, { done: number; total: number }>),
    waitingIds.length > 0
      ? latestWaitingClientStatusEvents(waitingIds)
      : Promise.resolve([]),
  ]);

  const executionSections =
    filter === "open"
      ? splitHomeExecutionQueue(execution, todayYmd, Number.MAX_SAFE_INTEGER)
      : null;

  if (waitingClient.length === 0) {
    return {
      subtaskTotals,
      stalledLabelByTaskId,
      executionTasks: execution,
      waitingClientTasks: [],
      executionSections,
    };
  }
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
    executionSections,
  };
}