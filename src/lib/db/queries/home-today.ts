import {
  countOpenWaitingClientTasks,
  listOpenWaitingClientTasksForHome,
  listTasks,
  type CrossFrenteTaskRow,
} from "@/lib/db/queries/tasks";
import {
  buildHomeTasksListPresentation,
  buildHomeWaitingClientPresentation,
} from "@/lib/tasks/tasks-list-present";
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

  const [myTasks, adminWaitingRows, adminWaitingCount] = await Promise.all([
    listTasks("open", assigneeForQueue),
    options.isAdmin ? listOpenWaitingClientTasksForHome() : null,
    options.isAdmin ? countOpenWaitingClientTasks() : null,
  ]);

  const myPresentation = await buildHomeTasksListPresentation(
    myTasks,
    "open",
    todayYmd,
  );

  let waitingClientSource: CrossFrenteTaskRow[];
  let stalledLabelByTaskId: Record<string, string>;
  let waitingClientCount: number;

  if (options.isAdmin && adminWaitingRows !== null && adminWaitingCount !== null) {
    const adminWaitingPresentation = await buildHomeWaitingClientPresentation(
      adminWaitingRows,
      todayYmd,
    );
    waitingClientSource = adminWaitingPresentation.waitingClientTasks;
    stalledLabelByTaskId = adminWaitingPresentation.stalledLabelByTaskId;
    waitingClientCount = adminWaitingCount;
  } else {
    waitingClientSource = myPresentation.waitingClientTasks;
    stalledLabelByTaskId = myPresentation.stalledLabelByTaskId;
    waitingClientCount = waitingClientSource.length;
  }

  const waitingClient = waitingClientSource.slice(0, HOME_WAITING_CLIENT_LIMIT);

  const queue = splitHomeExecutionQueue(
    myPresentation.executionTasks,
    todayYmd,
  );
  const queueCounts = countHomeQueueTotals(
    myPresentation.executionTasks,
    waitingClientSource,
    todayYmd,
  );
  if (options.isAdmin) {
    queueCounts.waitingClient = waitingClientCount;
  }

  return {
    todayYmd,
    missingPersonLink: !options.personId,
    queue,
    queueCounts,
    waitingClient,
    stalledLabelByTaskId,
  };
}