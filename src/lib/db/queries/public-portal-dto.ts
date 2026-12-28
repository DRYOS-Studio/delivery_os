import type { Database } from "@/lib/db/types";
import type { PublicIncidentListItem } from "@/lib/db/queries/incidents";
import type { OperationVillainListItem } from "@/lib/db/queries/operation-villains";
import type {
  PublicAttachmentItem,
  PublicDecisionItem,
  PublicMeetingItem,
  PublicOperationView,
} from "@/lib/db/queries/public";
import type {
  NextMoveItem,
  ReportContext,
  TeamPerson,
} from "@/lib/db/queries/public-report";
import type { QuickWinListItem } from "@/lib/db/queries/quick-wins";
import type { PublicTabPresence } from "@/lib/db/queries/public-tab-presence";

/** Campos que nunca podem aparecer no JSON exposto ao portal (testes recursivos). */
export const FORBIDDEN_PUBLIC_DTO_KEYS = [
  "cost",
  "mrr",
  "margin",
  "email",
  "phone",
  "whatsapp",
  "notes",
  "ntfy_topic",
  "ntfyTopic",
  "closed_via",
  "closedVia",
  "source",
  "occurrence_count",
  "occurrenceCount",
  "opened_by",
  "openedBy",
  "executor_id",
  "executorId",
  "executorEmail",
  "uploaded_by",
  "uploadedBy",
  "personId",
  "frenteId",
  "slug",
  "storage_path",
  "storagePath",
  "dedupe_key",
  "dedupeKey",
  "catalogLineLabel",
  "catalog_group",
  "product_line",
  "openerEmail",
] as const;

export type PublicWaitingClientTask = {
  id: string;
  title: string;
  dueDate: string | null;
};

export type PublicFrenteProgress = {
  id: string;
  name: string;
  phaseLabel: string;
  actionableStatus: string;
  actionableStatusSince: string;
};

export type PublicOperationHeader = {
  id: string;
  name: string;
  clientName: string;
  status: Database["public"]["Enums"]["operation_status"];
  responseHours: number | null;
  resolutionHours: number | null;
};

export type PublicQuickWinDelivery = {
  id: string;
  title: string;
  description: string | null;
  happenedAt: string;
  impacts: Array<{
    id: string;
    impactPct: number;
    villainName: string;
    villainIconName: string;
  }>;
};

export type PublicVillainChallenge = {
  id: string;
  villainId: string;
  name: string;
  iconName: string;
  pillVariant: string;
  initialSeverity: OperationVillainListItem["initialSeverity"];
  progressPct: number;
  narrative: string;
};

export type PublicTeamMember = {
  name: string;
  roleLabel: string;
  kind: "internal" | "external";
};

export type PublicNextStep = {
  id: string;
  kind: "task" | "meeting";
  title: string;
  date: string;
  etaLabel: string;
};

const PHASE_LABEL = {
  descoberta: "Descoberta",
  execucao: "Execução",
  entrega: "Entrega",
  encerrada: "Encerrada",
} as const;

export function mapPublicOperationHeader(
  op: PublicOperationView,
): PublicOperationHeader {
  return {
    id: op.id,
    name: op.name,
    clientName: op.clientName,
    status: op.status,
    responseHours: op.responseHours,
    resolutionHours: op.resolutionHours,
  };
}

export function mapPublicFrentesProgress(
  frentes: PublicOperationView["frentes"],
): PublicFrenteProgress[] {
  return frentes.map((f) => ({
    id: f.id,
    name: f.name,
    phaseLabel: PHASE_LABEL[f.phase],
    actionableStatus: f.actionableStatus,
    actionableStatusSince: f.actionableStatusSince,
  }));
}

export function mapPublicWaitingTask(row: {
  id: string;
  title: string;
  due_date: string | null;
}): PublicWaitingClientTask {
  return {
    id: row.id,
    title: row.title,
    dueDate: row.due_date,
  };
}

export function mapPublicQuickWinDelivery(
  item: QuickWinListItem,
): PublicQuickWinDelivery {
  return {
    id: item.id,
    title: item.title,
    description: item.description,
    happenedAt: item.happenedAt,
    impacts: item.impacts.map((imp) => ({
      id: imp.id,
      impactPct: imp.impactPct,
      villainName: imp.villain.name,
      villainIconName: imp.villain.iconName,
    })),
  };
}

export function mapPublicVillainChallenge(
  item: OperationVillainListItem,
  narrative: string,
): PublicVillainChallenge {
  return {
    id: item.id,
    villainId: item.villainId,
    name: item.villain.name,
    iconName: item.villain.iconName,
    pillVariant: item.villain.pillVariant,
    initialSeverity: item.initialSeverity,
    progressPct: item.progressPct,
    narrative,
  };
}

export function mapPublicTeamMember(person: TeamPerson): PublicTeamMember {
  return {
    name: person.name,
    roleLabel: person.roleLabel,
    kind: person.kind,
  };
}

export function mapPublicNextStep(item: NextMoveItem): PublicNextStep {
  return {
    id: item.id,
    kind: item.kind,
    title: item.title,
    date: item.date,
    etaLabel: item.etaLabel,
  };
}

export function mapPublicMeeting(item: PublicMeetingItem): PublicMeetingItem {
  return {
    id: item.id,
    title: item.title,
    scheduledAt: item.scheduledAt,
    notes: item.notes,
  };
}

export function mapPublicDecision(item: PublicDecisionItem): PublicDecisionItem {
  return {
    id: item.id,
    title: item.title,
    decision: item.decision,
    context: item.context,
    decidedAt: item.decidedAt,
  };
}

export function mapPublicAttachment(
  item: PublicAttachmentItem,
): PublicAttachmentItem {
  return {
    id: item.id,
    filename: item.filename,
    mimeType: item.mimeType,
    sizeBytes: item.sizeBytes,
    description: item.description,
    createdAt: item.createdAt,
  };
}

export function mapPublicIncident(
  item: PublicIncidentListItem,
): PublicIncidentListItem {
  return {
    id: item.id,
    title: item.title,
    description: item.description,
    severity: item.severity,
    status: item.status,
    openedAt: item.openedAt,
    respondedAt: item.respondedAt,
    resolvedAt: item.resolvedAt,
    problemOrigin: item.problemOrigin,
  };
}

export type PublicResumoDto = {
  waitingOnYou: PublicWaitingClientTask[];
  frentesProgress: PublicFrenteProgress[];
  monthDeliveries: PublicQuickWinDelivery[];
  monthDeliveriesTitle: string;
  nextSteps: PublicNextStep[];
  challenges: PublicVillainChallenge[];
  team: PublicTeamMember[];
};

export function buildPublicResumoDto(
  report: ReportContext,
  waitingOnYou: PublicWaitingClientTask[],
  frentes: PublicFrenteProgress[],
): PublicResumoDto {
  const monthDeliveries = report.quickWins.map(mapPublicQuickWinDelivery);
  const monthDeliveriesTitle = `Entregas de ${report.period.monthLabel}`;
  return {
    waitingOnYou,
    frentesProgress: frentes,
    monthDeliveries,
    monthDeliveriesTitle,
    nextSteps: report.nextMoves.map(mapPublicNextStep),
    challenges: report.villains.map((v) =>
      mapPublicVillainChallenge(
        v,
        report.narrativesByVillainId[v.villainId] ?? v.villain.description,
      ),
    ),
    team: report.team.map(mapPublicTeamMember),
  };
}

export function mergeTabPresence(
  fromOp: Pick<PublicTabPresence, "frentes">,
  fetched: Omit<PublicTabPresence, "frentes">,
): PublicTabPresence {
  return { frentes: fromOp.frentes, ...fetched };
}

export function collectForbiddenKeys(
  value: unknown,
  found = new Set<string>(),
): Set<string> {
  if (value === null || typeof value !== "object") return found;
  if (Array.isArray(value)) {
    for (const entry of value) collectForbiddenKeys(entry, found);
    return found;
  }
  for (const [key, child] of Object.entries(value)) {
    if (
      (FORBIDDEN_PUBLIC_DTO_KEYS as readonly string[]).includes(key)
    ) {
      found.add(key);
    }
    collectForbiddenKeys(child, found);
  }
  return found;
}