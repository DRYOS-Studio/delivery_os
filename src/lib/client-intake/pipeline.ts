import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import {
  effectiveInvitationStatus,
  type RegistrationInvitationListItem,
} from "@/lib/db/queries/client-registration-invitations";
import {
  approvedSetupAlertAnchorIso,
  buildContractGateAlerts,
  intakeContractPipelineStage,
  type ContractGateSnapshot,
  type ContractSummary,
} from "@/lib/client-intake/contract-gate";
import {
  INTAKE_ALERT_DAYS_APPROVED_SETUP,
  INTAKE_ALERT_DAYS_AWAITING_CONTRACT_SIGNATURE,
  INTAKE_ALERT_DAYS_FILLED_STUCK,
  INTAKE_ALERT_DAYS_INVITE_EXPIRING,
} from "@/lib/client-intake/constants";
import { isInviteNegotiationPaused } from "@/lib/client-intake/invite-pause";
import {
  computeIntakeSetupPhase,
  resolveAppliedIntakeTemplateId,
  type IntakePipelineTaskRow,
} from "@/lib/client-intake/intake-template-detection";
import { templateParentTitles } from "@/lib/task-templates/apply-template";
import {
  calendarDateInTimeZone,
  calendarDaysBetween,
  TASKS_TIME_ZONE,
} from "@/lib/tasks/due-badge";
import {
  isActiveStatus,
  type OperationStatus,
} from "@/lib/utils/operation-status";
import {
  defaultTaskStatusCatalog,
  isDoneStatus,
} from "@/lib/tasks/task-status-catalog";
import type { IntakePipelineStage } from "@/lib/client-intake/pipeline-types";

export type { IntakePipelineStage } from "@/lib/client-intake/pipeline-types";

export type IntakePipelineRow = {
  rowKey: string;
  invitationId: string;
  clientId: string | null;
  displayName: string;
  stage: IntakePipelineStage;
  stageLabel: string;
  daysInStage: number;
  effectiveInviteStatus: string;
  collapsed: boolean;
  operationId: string | null;
  frenteId: string | null;
  templateId: string | null;
  onboardingD0: string | null;
  clientLabel: string;
};

export type IntakeActionableAlert = {
  id: string;
  message: string;
  primaryLabel: string;
  primaryHref?: string;
  primaryInvitationId?: string;
  secondaryLabel?: string;
  secondaryInvitationId?: string;
};

type ClientBundle = {
  id: string;
  name: string;
  journey_status: Database["public"]["Enums"]["client_journey_status"];
  intake_hold_reason: string | null;
  intake_held_at: string | null;
  onboarding_d0: string | null;
};

type TaskRow = IntakePipelineTaskRow & {
  id: string;
  due_date: string | null;
  status: string;
};

const STAGE_LABELS: Record<IntakePipelineStage, string> = {
  convite_enviado: "Convite enviado",
  cadastro_preenchido: "Cadastro preenchido (aguardando aprovação)",
  pausa_negociacao: "Em pausa: negociação",
  contrato_pendente: "Contrato pendente",
  aguardando_assinatura: "Aguardando assinatura",
  aprovado_setup: "Aprovado / Setup da operação",
  aguardando_cronograma: "Aguardando cronograma / D0",
  setup_pendente: "Setup pendente",
  em_implantacao: "Em implantação",
};

function daysSinceInstant(iso: string, todayYmd: string): number {
  const day = iso.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return 0;
  return Math.max(0, calendarDaysBetween(day, todayYmd));
}

function stageAnchorIso(
  stage: IntakePipelineStage,
  invite: RegistrationInvitationListItem,
  client: ClientBundle | null,
): string {
  if (stage === "convite_enviado") return invite.createdAt;
  if (stage === "cadastro_preenchido" || stage === "pausa_negociacao") {
    return invite.submittedAt ?? invite.createdAt;
  }
  if (
    stage === "aprovado_setup" ||
    stage === "contrato_pendente" ||
    stage === "aguardando_assinatura"
  ) {
    return invite.approvedAt ?? invite.createdAt;
  }
  if (stage === "aguardando_cronograma" && client?.intake_held_at) {
    return client.intake_held_at;
  }
  if (client?.onboarding_d0) return `${client.onboarding_d0}T12:00:00.000Z`;
  return invite.approvedAt ?? invite.createdAt;
}

async function loadTemplateParents(
  supabase: SupabaseClient<Database>,
  templateId: string,
  clientLabel: string,
): Promise<string[]> {
  const { data, error } = await supabase
    .from("task_template_items")
    .select("id, parent_item_id, title, sort_order")
    .eq("template_id", templateId);
  if (error) throw new Error(`loadTemplateParents: ${error.message}`);
  return templateParentTitles(
    (data ?? []).map((i) => ({
      ...i,
      description: null,
      task_kind: "general",
      due_offset_days: null,
      default_status: null,
    })),
    clientLabel,
  );
}

const EMPTY_ID = "00000000-0000-4000-8000-000000000000";

export async function buildClientIntakePipeline(
  supabase: SupabaseClient<Database>,
  invites: RegistrationInvitationListItem[],
  defaultTemplateId: string | null,
  intakeTemplateIdsForDetection: string[],
): Promise<{ rows: IntakePipelineRow[]; alerts: IntakeActionableAlert[] }> {
  const todayYmd = calendarDateInTimeZone(new Date(), TASKS_TIME_ZONE);
  const now = new Date();

  const approvedClientIds = Array.from(
    new Set(
      invites
        .map((i) => i.approvedClientId)
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const clientsById = new Map<string, ClientBundle>();
  const gatesByClientId = new Map<
    string,
    { overrideAt: string | null; createdAt: string }
  >();
  const contractsByClientId = new Map<string, ContractSummary[]>();

  if (approvedClientIds.length > 0) {
    const { data: clients, error } = await supabase
      .from("clients")
      .select(
        "id, name, journey_status, intake_hold_reason, intake_held_at, onboarding_d0",
      )
      .in("id", approvedClientIds)
      .is("archived_at", null);
    if (error) throw new Error(`buildClientIntakePipeline.clients: ${error.message}`);
    for (const c of clients ?? []) clientsById.set(c.id, c);

    const { data: gates, error: gateErr } = await supabase
      .from("client_contract_gates")
      .select("client_id, created_at, override_at")
      .in("client_id", approvedClientIds);
    if (gateErr) {
      throw new Error(`buildClientIntakePipeline.gates: ${gateErr.message}`);
    }
    for (const g of gates ?? []) {
      gatesByClientId.set(g.client_id, {
        overrideAt: g.override_at,
        createdAt: g.created_at,
      });
    }

    const { data: contracts, error: contractErr } = await supabase
      .from("client_contracts")
      .select("id, client_id, status, status_changed_at, start_date, signature_status")
      .in("client_id", approvedClientIds);
    if (contractErr) {
      throw new Error(`buildClientIntakePipeline.contracts: ${contractErr.message}`);
    }
    for (const row of contracts ?? []) {
      const list = contractsByClientId.get(row.client_id) ?? [];
      list.push({
        id: row.id,
        status: row.status,
        statusChangedAt: row.status_changed_at,
        startDate: row.start_date,
        signatureStatus: row.signature_status,
      });
      contractsByClientId.set(row.client_id, list);
    }
  }

  const opClientFilter = approvedClientIds.length ? approvedClientIds : [EMPTY_ID];
  const { data: ops, error: opsErr } = await supabase
    .from("operations")
    .select("id, client_id, archived_at, status")
    .in("client_id", opClientFilter);
  if (opsErr) throw new Error(`buildClientIntakePipeline.ops: ${opsErr.message}`);

  const allOpsByClient = new Map<string, number>();
  for (const o of ops ?? []) {
    allOpsByClient.set(o.client_id, (allOpsByClient.get(o.client_id) ?? 0) + 1);
  }

  const activeOps = (ops ?? []).filter(
    (o) =>
      !o.archived_at && isActiveStatus(o.status as OperationStatus),
  );
  const activeOpIds = activeOps.map((o) => o.id);

  const { data: frentes, error: frErr } = await supabase
    .from("frentes")
    .select("id, operation_id, archived_at, name")
    .in("operation_id", activeOpIds.length ? activeOpIds : [EMPTY_ID])
    .is("archived_at", null);
  if (frErr) throw new Error(`buildClientIntakePipeline.frentes: ${frErr.message}`);

  const frenteIds = (frentes ?? []).map((f) => f.id);
  const { data: tasks, error: taskErr } = await supabase
    .from("tasks")
    .select("id, frente_id, parent_task_id, title, due_date, status")
    .in("frente_id", frenteIds.length ? frenteIds : [EMPTY_ID])
    .is("area_id", null);
  if (taskErr) throw new Error(`buildClientIntakePipeline.tasks: ${taskErr.message}`);

  const templateParentsCache = new Map<string, string[]>();
  const intakeTemplatesResolved: { id: string; parentTitles: string[] }[] = [];
  for (const templateId of intakeTemplateIdsForDetection) {
    const cacheKey = `meta:${templateId}`;
    let parents = templateParentsCache.get(cacheKey);
    if (!parents) {
      parents = await loadTemplateParents(supabase, templateId, "");
      templateParentsCache.set(cacheKey, parents);
    }
    intakeTemplatesResolved.push({ id: templateId, parentTitles: parents });
  }

  const rows: IntakePipelineRow[] = [];
  const alerts: IntakeActionableAlert[] = [];

  for (const invite of invites) {
    const effective = effectiveInvitationStatus(
      { status: invite.status, expires_at: invite.expiresAt },
      now,
    );
    const collapsed =
      invite.status === "cancelado" ||
      (invite.status === "enviado" && effective === "expirado");

    const client =
      invite.approvedClientId && clientsById.get(invite.approvedClientId)
        ? clientsById.get(invite.approvedClientId)!
        : null;

    if (client?.journey_status === "ativo") continue;

    let stage: IntakePipelineStage = "convite_enviado";
    let operationId: string | null = null;
    let frenteId: string | null = null;
    let modelApplied = false;
    let appliedTemplateId: string | null = null;
    const clientLabel = client?.name ?? invite.prefillContactName;

    if (collapsed) {
      stage = "convite_enviado";
    } else if (invite.status === "enviado" && effective === "enviado") {
      stage = "convite_enviado";
    } else if (invite.status === "preenchido") {
      stage = isInviteNegotiationPaused(invite.inviteNote)
        ? "pausa_negociacao"
        : "cadastro_preenchido";
    } else if (invite.status === "aprovado" && client) {
      const clientOps = activeOps.filter((o) => o.client_id === client.id);
      const op = clientOps[0] ?? null;
      operationId = op?.id ?? null;
      const opFrentes = op
        ? (frentes ?? []).filter((f) => f.operation_id === op.id)
        : [];
      const frente = opFrentes[0] ?? null;
      frenteId = frente?.id ?? null;

      if (!operationId || !frenteId) {
        const gate = gatesByClientId.get(client.id);
        const contractList = contractsByClientId.get(client.id) ?? [];
        const snap: ContractGateSnapshot = {
          inGate: Boolean(gate),
          overrideAt: gate?.overrideAt ?? null,
          hasAnyOperation: (allOpsByClient.get(client.id) ?? 0) > 0,
          contracts: contractList,
        };
        const contractStage = intakeContractPipelineStage(snap, Boolean(operationId));
        if (contractStage) {
          stage = contractStage;
        } else {
          stage = "aprovado_setup";
        }
      } else {
        const taskRows = (tasks ?? []) as TaskRow[];
        const templatesForClient = await Promise.all(
          intakeTemplatesResolved.map(async (meta) => {
            const cacheKey = `${meta.id}:${clientLabel}`;
            let parents = templateParentsCache.get(cacheKey);
            if (!parents) {
              parents = await loadTemplateParents(supabase, meta.id, clientLabel);
              templateParentsCache.set(cacheKey, parents);
            }
            return { id: meta.id, parentTitles: parents };
          }),
        );
        const detectedTemplateId = resolveAppliedIntakeTemplateId(
          taskRows,
          frenteId,
          templatesForClient,
        );
        const setup = computeIntakeSetupPhase({
          defaultTemplateId,
          detectedTemplateId,
          journeyStatus: client.journey_status,
          intakeHoldReason: client.intake_hold_reason,
        });
        stage = setup.stage;
        modelApplied = setup.modelApplied;
        appliedTemplateId = setup.templateIdForUi;
      }
    }

    const daysInStage = daysSinceInstant(stageAnchorIso(stage, invite, client), todayYmd);

    rows.push({
      rowKey: invite.id,
      invitationId: invite.id,
      clientId: client?.id ?? invite.approvedClientId,
      displayName: client?.name ?? invite.prefillContactName,
      stage,
      stageLabel: STAGE_LABELS[stage],
      daysInStage,
      effectiveInviteStatus: collapsed && invite.status === "enviado" ? "expirado" : effective,
      collapsed,
      operationId,
      frenteId,
      templateId: appliedTemplateId,
      onboardingD0: client?.onboarding_d0 ?? null,
      clientLabel,
    });

    if (collapsed) {
      if (invite.status === "enviado" && effective === "expirado") {
        alerts.push({
          id: `expired-${invite.id}`,
          message: `Convite de ${clientLabel} expirou sem preenchimento.`,
          primaryLabel: "Regerar link",
          primaryInvitationId: invite.id,
        });
      }
      continue;
    }
    if (stage === "pausa_negociacao") continue;

    if (stage === "convite_enviado" && effective === "enviado") {
      const daysToExpire = calendarDaysBetween(
        todayYmd,
        invite.expiresAt.slice(0, 10),
      );
      if (daysToExpire >= 0 && daysToExpire <= INTAKE_ALERT_DAYS_INVITE_EXPIRING) {
        alerts.push({
          id: `expiring-${invite.id}`,
          message: `Convite de ${clientLabel} expira em ${daysToExpire} dia(s).`,
          primaryLabel: "Copiar link",
          primaryInvitationId: invite.id,
        });
      }
    }

    if (stage === "cadastro_preenchido" && invite.submittedAt) {
      const stuck = daysSinceInstant(invite.submittedAt, todayYmd);
      if (stuck > INTAKE_ALERT_DAYS_FILLED_STUCK) {
        alerts.push({
          id: `filled-stuck-${invite.id}`,
          message: `Cadastro de ${clientLabel} aguardando aprovação há ${stuck} dia(s).`,
          primaryLabel: "Revisar e aprovar",
          primaryHref: `/clients/registration-invites/${invite.id}`,
          secondaryLabel: "Colocar em pausa",
          secondaryInvitationId: invite.id,
        });
      }
    }

    if (
      (stage === "contrato_pendente" || stage === "aguardando_assinatura") &&
      invite.approvedAt &&
      client
    ) {
      const gate = gatesByClientId.get(client.id);
      const contractList = contractsByClientId.get(client.id) ?? [];
      const signedAt = contractList
        .filter((c) => c.status === "vigente")
        .map((c) => c.statusChangedAt)
        .filter((v): v is string => Boolean(v))
        .sort()
        .pop();
      alerts.push(
        ...buildContractGateAlerts({
          clientId: client.id,
          clientLabel,
          stage: stage === "contrato_pendente" ? "contrato_pendente" : "aguardando_assinatura",
          contracts: contractList,
          approvedSetupAnchorIso: approvedSetupAlertAnchorIso({
            approvedAtIso: invite.approvedAt,
            overrideAtIso: gate?.overrideAt ?? null,
            signedAtIso: signedAt ?? null,
          }),
          overrideAtIso: gate?.overrideAt ?? null,
          signedAtIso: signedAt ?? null,
          todayYmd,
          alertDaysApprovedSetup: INTAKE_ALERT_DAYS_APPROVED_SETUP,
          alertDaysAwaitingSignature: INTAKE_ALERT_DAYS_AWAITING_CONTRACT_SIGNATURE,
        }),
      );
    }

    if (stage === "aprovado_setup" && invite.approvedAt && client) {
      const gate = gatesByClientId.get(client.id);
      const contractList = contractsByClientId.get(client.id) ?? [];
      const signedAt = contractList
        .filter((c) => c.status === "vigente")
        .map((c) => c.statusChangedAt)
        .filter((v): v is string => Boolean(v))
        .sort()
        .pop();
      const anchorIso = approvedSetupAlertAnchorIso({
        approvedAtIso: invite.approvedAt,
        overrideAtIso: gate?.overrideAt ?? null,
        signedAtIso: signedAt ?? null,
      });
      const waitDays = daysSinceInstant(anchorIso, todayYmd);
      if (waitDays > INTAKE_ALERT_DAYS_APPROVED_SETUP) {
        alerts.push({
          id: `approved-setup-${client.id}`,
          message: `${clientLabel} aprovado sem operação ou frente há mais de 1 dia.`,
          primaryLabel: "Configurar operação",
          primaryHref: `/clients/${client.id}/entrada`,
        });
      }
    }

    if (
      stage === "em_implantacao" &&
      operationId &&
      frenteId &&
      modelApplied
    ) {
      const frenteTasks = (tasks ?? []).filter((t) => t.frente_id === frenteId);
      const anyOpenWithDue = frenteTasks.some(
        (t) =>
          t.due_date &&
          !isDoneStatus(t.status, defaultTaskStatusCatalog()),
      );
      if (frenteTasks.length > 0 && !anyOpenWithDue) {
        alerts.push({
          id: `no-due-${frenteId}`,
          message: `${clientLabel} em implantação sem tarefa aberta com prazo.`,
          primaryLabel: "Abrir frente",
          primaryHref: `/operations/${operationId}/frentes/${frenteId}`,
        });
      }
    }
  }

  const primary = rows.filter((r) => !r.collapsed);
  const collapsedRows = rows.filter((r) => r.collapsed);
  primary.sort((a, b) => b.daysInStage - a.daysInStage);
  collapsedRows.sort((a, b) => a.displayName.localeCompare(b.displayName));

  return { rows: [...primary, ...collapsedRows], alerts };
}