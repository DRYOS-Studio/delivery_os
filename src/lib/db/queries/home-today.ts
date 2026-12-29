import { cache } from "react";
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

/**
 * Admin waiting client: todas com status `waiting_client` em operações ativas
 * (mesmos filtros que `listTasks("open")` exceto o teto de 200 abertas mistas).
 * Contagem `countOpenWaitingClientTasks` usa o mesmo conjunto.
 */
async function loadHomeTodayTasksImpl(options: {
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

  const [myPresentation, adminWaitingPresentation] = await Promise.all([
    buildHomeTasksListPresentation(myTasks, "open", todayYmd),
    options.isAdmin && adminWaitingRows !== null
      ? buildHomeWaitingClientPresentation(adminWaitingRows, todayYmd)
      : Promise.resolve(null),
  ]);

  let waitingClientSource: CrossFrenteTaskRow[];
  let stalledLabelByTaskId: Record<string, string>;
  let waitingClientCount: number;

  if (
    options.isAdmin &&
    adminWaitingPresentation !== null &&
    adminWaitingCount !== null
  ) {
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

export const loadHomeTodayTasks = cache(
  (isAdmin: boolean, personId: string | null): Promise<HomeTodayTaskData> =>
    loadHomeTodayTasksImpl({ isAdmin, personId }),
);