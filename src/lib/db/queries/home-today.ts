import { listTasks, type CrossFrenteTaskRow } from "@/lib/db/queries/tasks";
import { buildTasksListPresentation } from "@/lib/tasks/tasks-list-present";
import {
  HOME_WAITING_CLIENT_LIMIT,
  countHomeQueueTotals,
  splitHomeExecutionQueue,
  type HomeQueueCounts,
  type HomeQueueSections,
} from "@/lib/home/home-queue";
import { homeTodayYmd } from "@/lib/home/home-greeting";

export type HomeTodayTaskData = {
  todayYmd: string;
  missingPersonLink: boolean;
  queue: HomeQueueSections;
  queueCounts: HomeQueueCounts;
  waitingClient: CrossFrenteTaskRow[];
  stalledLabelByTaskId: Record<string, string>;
};

export async function loadHomeTodayTasks(options: {
  isAdmin: boolean;
  personId: string | null;
}): Promise<HomeTodayTaskData> {
  const todayYmd = homeTodayYmd();
  const assigneeForQueue = options.personId ?? undefined;

  const myTasks = await listTasks("open", assigneeForQueue);

  const queuePresentation = await buildTasksListPresentation(
    myTasks,
    "open",
    todayYmd,
  );

  let waitingClientSource = queuePresentation.waitingClientTasks;
  let stalledLabelByTaskId = queuePresentation.stalledLabelByTaskId;

  if (options.isAdmin) {
    const allPresentation = await buildTasksListPresentation(
      await listTasks("open", undefined),
      "open",
      todayYmd,
    );
    waitingClientSource = allPresentation.waitingClientTasks;
    stalledLabelByTaskId = allPresentation.stalledLabelByTaskId;
  }

  const waitingClient = waitingClientSource.slice(0, HOME_WAITING_CLIENT_LIMIT);

  const queue = splitHomeExecutionQueue(
    queuePresentation.executionTasks,
    todayYmd,
  );
  const queueCounts = countHomeQueueTotals(
    queuePresentation.executionTasks,
    waitingClientSource,
    todayYmd,
  );

  return {
    todayYmd,
    missingPersonLink: !options.personId,
    queue,
    queueCounts,
    waitingClient,
    stalledLabelByTaskId,
  };
}