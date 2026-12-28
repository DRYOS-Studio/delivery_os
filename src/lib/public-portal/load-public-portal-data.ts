import type { PublicIncidentListItem } from "@/lib/db/queries/incidents";
import {
  buildPublicResumoDto,
  mapPublicAttachment,
  mapPublicDecision,
  mapPublicFrentesProgress,
  mapPublicIncident,
  mapPublicMeeting,
  mapPublicOperationHeader,
  mapPublicWaitingTask,
  mergeTabPresence,
  type PublicOperationHeader,
  type PublicResumoDto,
} from "@/lib/db/queries/public-portal-dto";
import { fetchPublicTabPresence } from "@/lib/db/queries/public-tab-presence";
import {
  getOperationPublicView,
  listPublicAttachments,
  listPublicDecisions,
  listPublicMeetings,
  type PublicAttachmentItem,
  type PublicDecisionItem,
  type PublicMeetingItem,
} from "@/lib/db/queries/public";
import {
  getReportContext,
  listPublicWaitingClientTasks,
} from "@/lib/db/queries/public-report";
import type { Period } from "@/lib/utils/period";
import { resolvePublicTab, type PublicTabKey } from "@/lib/public-portal/public-tabs";
import type { PublicTabPresence } from "@/lib/db/queries/public-tab-presence";

export type PublicPortalTabPayload =
  | { tab: "visao"; resumo: PublicResumoDto }
  | { tab: "frentes"; frentes: ReturnType<typeof mapPublicFrentesProgress> }
  | {
      tab: "eventos";
      meetings: PublicMeetingItem[];
      decisions: PublicDecisionItem[];
    }
  | { tab: "anexos"; attachments: PublicAttachmentItem[] }
  | {
      tab: "sla";
      incidents: PublicIncidentListItem[];
      sla: { responseHours: number | null; resolutionHours: number | null };
    };

export type LoadedPublicPortal = {
  header: PublicOperationHeader;
  presence: PublicTabPresence;
  activeTab: PublicTabKey;
  payload: PublicPortalTabPayload;
};

export type PublicPortalQueryDeps = {
  getOperationPublicView: typeof getOperationPublicView;
  fetchPublicTabPresence: typeof fetchPublicTabPresence;
  getReportContext: typeof getReportContext;
  listPublicWaitingClientTasks: typeof listPublicWaitingClientTasks;
  listPublicMeetings: typeof listPublicMeetings;
  listPublicDecisions: typeof listPublicDecisions;
  listPublicAttachments: typeof listPublicAttachments;
  listPublicIncidents: (
    operationId: string,
  ) => Promise<PublicIncidentListItem[]>;
};

const defaultDeps: PublicPortalQueryDeps = {
  getOperationPublicView,
  fetchPublicTabPresence,
  getReportContext,
  listPublicWaitingClientTasks,
  listPublicMeetings,
  listPublicDecisions,
  listPublicAttachments,
  listPublicIncidents: async (operationId) => {
    const { listPublicIncidents } = await import("@/lib/db/queries/incidents");
    const rows = await listPublicIncidents(operationId);
    return rows.map((r) => mapPublicIncident(r));
  },
};

export async function loadPublicPortalData(
  operationId: string,
  tabRaw: string | undefined,
  period: Period,
  deps: PublicPortalQueryDeps = defaultDeps,
): Promise<LoadedPublicPortal | null> {
  const op = await deps.getOperationPublicView(operationId);
  if (!op) return null;

  const fetchedPresence = await deps.fetchPublicTabPresence(operationId, {
    responseHours: op.responseHours,
    resolutionHours: op.resolutionHours,
  });
  const presence = mergeTabPresence(
    { frentes: op.frentes.length >= 1 },
    fetchedPresence,
  );
  const activeTab = resolvePublicTab(tabRaw, presence);
  const header = mapPublicOperationHeader(op);

  if (activeTab === "visao") {
    const [report, waitingRows] = await Promise.all([
      deps.getReportContext(operationId, period),
      deps.listPublicWaitingClientTasks(operationId),
    ]);
    if (!report) return null;
    const waitingOnYou = waitingRows.map(mapPublicWaitingTask);
    const resumo = buildPublicResumoDto(
      report,
      waitingOnYou,
      mapPublicFrentesProgress(op.frentes),
    );
    return { header, presence, activeTab, payload: { tab: "visao", resumo } };
  }

  if (activeTab === "frentes") {
    return {
      header,
      presence,
      activeTab,
      payload: {
        tab: "frentes",
        frentes: mapPublicFrentesProgress(op.frentes),
      },
    };
  }

  if (activeTab === "eventos") {
    const [meetings, decisions] = await Promise.all([
      deps.listPublicMeetings(operationId),
      deps.listPublicDecisions(operationId),
    ]);
    return {
      header,
      presence,
      activeTab,
      payload: {
        tab: "eventos",
        meetings: meetings.map(mapPublicMeeting),
        decisions: decisions.map(mapPublicDecision),
      },
    };
  }

  if (activeTab === "anexos") {
    const attachments = await deps.listPublicAttachments(operationId);
    return {
      header,
      presence,
      activeTab,
      payload: {
        tab: "anexos",
        attachments: attachments.map(mapPublicAttachment),
      },
    };
  }

  const incidents = await deps.listPublicIncidents(operationId);
  return {
    header,
    presence,
    activeTab,
    payload: {
      tab: "sla",
      incidents,
      sla: {
        responseHours: op.responseHours,
        resolutionHours: op.resolutionHours,
      },
    },
  };
}

export { defaultDeps as publicPortalDefaultDeps };