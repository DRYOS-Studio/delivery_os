import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActivityFeedSection } from "@/components/domain/ActivityFeedSection";
import { OperationCommentsSection } from "@/components/domain/OperationCommentsSection";
import { AreaTasksSection } from "@/components/domain/AreaTasksSection";
import { AttachmentsSection } from "@/components/domain/AttachmentsSection";
import { CostSavedBanner } from "@/components/domain/CostSavedBanner";
import { CostsTab } from "@/components/domain/CostsTab";
import { FrentesListSection } from "@/components/domain/FrentesListSection";
import { OperationRepositoriesCollapsible } from "@/components/domain/OperationRepositoriesCollapsible";
import { OperationVisaoWork } from "@/components/domain/OperationVisaoWork";
import { OperationVisaoWorkSkeleton } from "@/components/domain/OperationVisaoWorkSkeleton";
import { MeetingsDecisionsTimeline } from "@/components/domain/MeetingsDecisionsTimeline";
import { OperationRiskBlockersSection } from "@/components/domain/OperationRiskBlockersSection";
import { OperationHero } from "@/components/domain/OperationHero";
import { OperationVillainsSection } from "@/components/domain/OperationVillainsSection";
import { PublicLinksSection } from "@/components/domain/PublicLinksSection";
import { QuickWinsSection } from "@/components/domain/QuickWinsSection";
import { SLASection } from "@/components/domain/SLASection";
import { ClientVaultAccessGate } from "@/components/domain/ClientVaultAccessGate";
import { ClientVaultSection } from "@/components/domain/ClientVaultSection";
import { OperationHubNav } from "@/components/domain/OperationHubNav";
import { createServer } from "@/lib/db/client";
import { fetchOperationHubPresence } from "@/lib/db/queries/operation-hub-presence";
import {
  normalizeOperationTab,
  type OperationTabKey,
} from "@/lib/utils/operation-hub-nav";
import {
  checkClientVaultAccess,
  type ClientVaultAccessResult,
} from "@/lib/vault/client-vault-access";
import {
  loadOperationVaultTabPage,
  type ClientVaultPageLoad,
} from "@/lib/vault/load-client-vault-page";
import { getProfile } from "@/lib/auth/server";
import { RestoreButton } from "@/components/domain/RestoreButton";
import { getOperationMonthlyCosts } from "@/lib/db/queries/operation-costs";
import { computeMargin, type MarginResult } from "@/lib/utils/margin";
import {
  countAttachmentsByMeeting,
  countOperationAttachments,
  listAttachmentsByOperation,
} from "@/lib/db/queries/attachments";
import { listActivityForOperation } from "@/lib/db/queries/activity";
import { listOperationComments } from "@/lib/db/queries/comments";
import { getBriefingFreshness } from "@/lib/db/queries/briefings";
import {
  countDecisionsByOperation,
  listDecisionsByOperation,
} from "@/lib/db/queries/decisions";
import {
  countOpenIncidents,
  listIncidentsByOperation,
} from "@/lib/db/queries/incidents";
import {
  countMeetingsByOperation,
  listMeetingsByOperation,
} from "@/lib/db/queries/meetings";
import { listOperationRiskBlockers } from "@/lib/db/queries/operation-risk-blockers";
import {
  listAvailableVillains,
  listVillainsByOperation,
} from "@/lib/db/queries/operation-villains";
import { canWriteOperation } from "@/lib/db/queries/operation-members";
import { listArchivedFrentesByOperation } from "@/lib/db/queries/frentes";
import { getOperation } from "@/lib/db/queries/operations";
import {
  listRepositoryLinksForOperation,
  listRepositoryLinksScopedToOperationOnly,
} from "@/lib/db/queries/repository-links";
import { listPublicLinksByOperation } from "@/lib/db/queries/publicLinks";
import { canCreateAreaTaskInOperation } from "@/lib/db/queries/areas";
import {
  listQuickWinCatalogPickerForOperation,
  type QuickWinCatalogListItem,
} from "@/lib/db/queries/quick-win-catalog";
import { listQuickWinsByOperation } from "@/lib/db/queries/quick-wins";
import {
  countAreaTasksByOperation,
  listAreaTasksByOperation,
} from "@/lib/db/queries/tasks";
import { listVillainNarratives } from "@/lib/db/queries/villain-narratives";
import { parseTaskPanelId } from "@/lib/tasks/tasks-view";
import { relativeFromNow } from "@/lib/utils/date";
import { getCurrentPeriod } from "@/lib/utils/period";
import { getBaseUrl } from "@/lib/utils/url";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Conteúdo pesado por tab — só a tab ativa busca (audit #14). Badges NUNCA
// derivam destas listas (vêm dos counts head:true do shell — listas de
// meetings/decisions têm limit 20 e fariam o badge flip-flopar entre tabs).
type TabContent = {
  meetings: Awaited<ReturnType<typeof listMeetingsByOperation>>;
  decisions: Awaited<ReturnType<typeof listDecisionsByOperation>>;
  meetingAttachmentCounts: Awaited<ReturnType<typeof countAttachmentsByMeeting>>;
  attachments: Awaited<ReturnType<typeof listAttachmentsByOperation>>;
  incidents: Awaited<ReturnType<typeof listIncidentsByOperation>>;
  operationVillains: Awaited<ReturnType<typeof listVillainsByOperation>>;
  availableVillains: Awaited<ReturnType<typeof listAvailableVillains>>;
  quickWins: Awaited<ReturnType<typeof listQuickWinsByOperation>>;
  villainNarratives: Awaited<ReturnType<typeof listVillainNarratives>>;
  quickWinCatalogItems: QuickWinCatalogListItem[];
  areaTasks: Awaited<ReturnType<typeof listAreaTasksByOperation>>;
  publicLinks: Awaited<ReturnType<typeof listPublicLinksByOperation>>;
  baseUrl: string;
  activityEvents: Awaited<ReturnType<typeof listActivityForOperation>>;
  operationComments: Awaited<ReturnType<typeof listOperationComments>>;
  riskBlockers: Awaited<ReturnType<typeof listOperationRiskBlockers>>;
  vaultPage: ClientVaultPageLoad | null;
};

function emptyTabContent(): TabContent {
  return {
    meetings: [],
    decisions: [],
    meetingAttachmentCounts: new Map(),
    attachments: [],
    incidents: [],
    operationVillains: [],
    availableVillains: [],
    quickWins: [],
    villainNarratives: {},
    quickWinCatalogItems: [],
    areaTasks: [],
    publicLinks: [],
    baseUrl: "",
    activityEvents: [],
    operationComments: [],
    riskBlockers: [],
    vaultPage: null,
  };
}

async function loadTabContent(
  tab: OperationTabKey,
  id: string,
  yyyymm: string,
  clientId: string,
  canAccessVault: boolean,
): Promise<TabContent> {
  const base = emptyTabContent();
  switch (tab) {
    case "visao": {
      const [
        operationVillains,
        availableVillains,
        quickWins,
        villainNarratives,
        quickWinCatalogItems,
        activityEvents,
        operationComments,
      ] = await Promise.all([
        listVillainsByOperation(id),
        listAvailableVillains(id),
        listQuickWinsByOperation(id),
        listVillainNarratives(id, yyyymm),
        listQuickWinCatalogPickerForOperation(id).then((rows) =>
          rows.map((r) => ({
            id: r.id,
            title: r.title,
            description: null,
            defaultImpactPct: null,
            suggestedVillainId: null,
            suggestedVillain: null,
            archivedAt: null,
          })),
        ),
        listActivityForOperation(id),
        listOperationComments(id),
      ]);
      return {
        ...base,
        operationVillains,
        availableVillains,
        quickWins,
        villainNarratives,
        quickWinCatalogItems,
        activityEvents,
        operationComments,
      };
    }
    case "eventos": {
      const [meetings, decisions, meetingAttachmentCounts, riskBlockers] =
        await Promise.all([
          listMeetingsByOperation(id),
          listDecisionsByOperation(id),
          countAttachmentsByMeeting(id),
          listOperationRiskBlockers(id),
        ]);
      return { ...base, meetings, decisions, meetingAttachmentCounts, riskBlockers };
    }
    case "anexos": {
      const attachments = await listAttachmentsByOperation(id, "none");
      return { ...base, attachments };
    }
    case "sla": {
      const incidents = await listIncidentsByOperation(id);
      return { ...base, incidents };
    }
    case "interno": {
      const areaTasks = await listAreaTasksByOperation(id);
      return { ...base, areaTasks };
    }
    case "publico": {
      const [publicLinks, baseUrl] = await Promise.all([
        listPublicLinksByOperation(id),
        getBaseUrl(),
      ]);
      return { ...base, publicLinks, baseUrl };
    }
    case "cofre": {
      if (!canAccessVault) return base;
      const supabase = await createServer();
      const vaultPage = await loadOperationVaultTabPage(supabase, clientId);
      return { ...base, vaultPage };
    }
    // Tabs sem query própria: frentes (op.frentes), briefing e custos (shell).
    case "frentes":
    case "briefing":
    case "custos":
      return base;
    default: {
      // Exhaustiveness: tab nova no union sem case aqui = erro de compile —
      // sem isso ela renderizaria vazia em silêncio (defaults do base).
      const _exhaustive: never = tab;
      return _exhaustive;
    }
  }
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; task?: string }>;
}) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();

  const currentPeriod = getCurrentPeriod();

  // Onda 1 — gates (isAdmin, showAreaTab, notFound cedo) + TUDO que depende só
  // de `id` (counts de badge, gates de escrita): não há razão pra serializar
  // atrás do profile. getProfile já era uma onda serial antes (audit #14).
  const opPromise = getOperation(id);
  const vaultAccessPromise: Promise<ClientVaultAccessResult> = opPromise.then(
    async (operation) => {
      if (!operation) return { kind: "forbidden" };
      const supabase = await createServer();
      return checkClientVaultAccess(supabase, operation.client.id);
    },
  );

  const [
    profile,
    op,
    vaultAccess,
    canCreateAreaTask,
    areaTasksCount,
    briefingFreshness,
    canWrite,
    meetingsCount,
    decisionsCount,
    attachmentsCount,
    openIncidentsCount,
    hubPresence,
    { tab: tabRaw, task: taskRaw },
  ] = await Promise.all([
    getProfile(),
    opPromise,
    vaultAccessPromise,
    canCreateAreaTaskInOperation(id),
    countAreaTasksByOperation(id),
    getBriefingFreshness(id),
    canWriteOperation(id),
    countMeetingsByOperation(id),
    countDecisionsByOperation(id),
    countOperationAttachments(id),
    countOpenIncidents(id),
    fetchOperationHubPresence(id),
    searchParams,
  ]);
  if (!op) notFound();

  const [repositoryLinks, operationOnlyLinks] = await Promise.all([
    listRepositoryLinksForOperation(op.client.id, op.id),
    listRepositoryLinksScopedToOperationOnly(op.id),
  ]);

  const isAdmin = profile?.role === "admin";
  // Frente arquivada não aparece em nenhuma outra tela (getFrente e o embed de
  // getOperation filtram) — é aqui que o restore item-a-item existe.
  const archivedFrentes = isAdmin
    ? await listArchivedFrentesByOperation(id)
    : [];
  // Aba "Área / Interno" só pra quem tem acesso de área: vê tarefa de área OU
  // pode criar (admin / membro de área com concessão). Some pro resto.
  const showAreaTab = areaTasksCount > 0 || canCreateAreaTask;

  const canAccessVault = vaultAccess.kind === "allowed";

  const tab = normalizeOperationTab({
    raw: tabRaw,
    isAdmin: Boolean(isAdmin),
    showAreaTab,
  });
  const panelTaskId =
    tab === "visao" ? parseTaskPanelId(taskRaw) : null;

  // Onda 2 — só o que depende dos gates: custos (precisa de isAdmin; NUNCA
  // roda pra member — antes rodava e o resultado era descartado; pra admin
  // roda em qualquer tab porque alimenta a margin do hero e o badge) e o
  // conteúdo da tab ativa (precisa do tab normalizado).
  const [costsBreakdown, tabContent] = await Promise.all([
    isAdmin ? getOperationMonthlyCosts(id) : null,
    loadTabContent(
      tab,
      id,
      currentPeriod.yyyymm,
      op.client.id,
      canAccessVault,
    ),
  ]);

  const {
    meetings,
    decisions,
    meetingAttachmentCounts,
    attachments,
    incidents,
    operationVillains,
    availableVillains,
    quickWins,
    villainNarratives,
    quickWinCatalogItems,
    areaTasks,
    publicLinks,
    baseUrl,
    activityEvents,
    operationComments,
    riskBlockers,
    vaultPage,
  } = tabContent;

  const margin: MarginResult | null =
    isAdmin && costsBreakdown
      ? computeMargin(op.monthlyRecurringRevenue, costsBreakdown.totalMonthly)
      : null;

  const briefingMeta = briefingFreshness.hasBriefing
    ? `Atualizado ${relativeFromNow(briefingFreshness.updatedAt)}`
    : undefined;

  return (
    <>
      <OperationHero
        op={op}
        briefingFreshness={briefingFreshness}
        isAdmin={isAdmin}
        margin={margin}
      />

      <OperationHubNav
        operationId={op.id}
        activeTab={tab}
        isAdmin={isAdmin}
        showAreaTab={showAreaTab}
        showCosts={Boolean(isAdmin && costsBreakdown)}
        canAccessVault={canAccessVault}
        frentesCount={op.frentes.length}
        eventosCount={meetingsCount + decisionsCount}
        {...(costsBreakdown
          ? {
              costsCount:
                costsBreakdown.adHocItems.length +
                costsBreakdown.upcomingCosts.length,
            }
          : {})}
        presence={hubPresence}
        attachmentsCount={attachmentsCount}
        openIncidentsCount={openIncidentsCount}
        areaTasksCount={areaTasksCount}
        briefingHas={briefingFreshness.hasBriefing}
        {...(briefingMeta !== undefined ? { briefingMeta } : {})}
      />

      {tab === "visao" && (
        <>
          <Suspense fallback={<OperationVisaoWorkSkeleton />}>
            <OperationVisaoWork
              operationId={op.id}
              clientId={op.client.id}
              frentes={op.frentes}
              tab={tab}
              panelTaskId={panelTaskId}
            />
          </Suspense>
          {(repositoryLinks.length > 0 || canWrite) && (
            <OperationRepositoriesCollapsible
              count={repositoryLinks.length}
              scope={{
                kind: "operation",
                clientId: op.client.id,
                operationId: op.id,
              }}
              displayLinks={repositoryLinks}
              manageableLinks={operationOnlyLinks}
              canManageLocal={canWrite}
              hint="Repositórios da Operação somam-se aos do Cliente; cada link mostra o escopo."
            />
          )}
          <OperationVillainsSection
            items={operationVillains}
            availableVillains={availableVillains}
            operationId={op.id}
            isAdmin={isAdmin}
            currentPeriodYyyymm={currentPeriod.yyyymm}
            currentPeriodLabel={`${currentPeriod.monthLabel} ${currentPeriod.year}`}
            narrativesByVillainId={villainNarratives}
          />
          <QuickWinsSection
            quickWins={quickWins}
            operationId={op.id}
            operationVillains={operationVillains}
            operationFrentes={op.frentes.map((f) => ({
              id: f.id,
              name: f.name,
            }))}
            catalogItems={quickWinCatalogItems}
            isAdmin={isAdmin}
          />
          <ActivityFeedSection
            events={activityEvents}
            scope={{ kind: "operation", operationId: id }}
          />
          {profile?.user?.id ? (
            <OperationCommentsSection
              operationId={op.id}
              comments={operationComments}
              currentUserId={profile.user.id}
              isAdmin={isAdmin}
            />
          ) : null}
        </>
      )}

      {tab === "frentes" && (
        <>
          <FrentesListSection
            frentes={op.frentes}
            operationId={op.id}
            canWrite={canWrite}
          />

          {isAdmin && archivedFrentes.length > 0 && (
            <section className="mt-10">
              <h2 className="font-display text-base text-ink font-semibold mb-3">
                Arquivadas
                <span className="font-mono text-[10px] text-mute uppercase tracking-wide ml-2">
                  {archivedFrentes.length}
                </span>
              </h2>
              <div className="bg-card border border-line rounded divide-y divide-line">
                {archivedFrentes.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between px-4 py-3"
                  >
                    <p className="text-sm text-ink-soft truncate">{f.name}</p>
                    <RestoreButton kind="frente" id={f.id} name={f.name} />
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {tab === "briefing" && (
        <section className="mb-9">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-lg text-ink font-semibold">
              Briefing vivo
            </h2>
            <Link
              href={`/operations/${op.id}/briefing`}
              className="font-mono text-xs text-oak hover:underline"
            >
              {briefingFreshness.hasBriefing
                ? "Abrir briefing →"
                : "Criar briefing →"}
            </Link>
          </div>
          <p className="text-sm text-mute">
            {briefingFreshness.hasBriefing
              ? `Última atualização ${relativeFromNow(briefingFreshness.updatedAt)}.`
              : "Esta Operação ainda não tem briefing."}
          </p>
        </section>
      )}

      {tab === "eventos" && (
        <>
          <MeetingsDecisionsTimeline
            meetings={meetings}
            decisions={decisions}
            operationId={op.id}
            meetingAttachmentCounts={meetingAttachmentCounts}
            canWrite={canWrite}
          />
          <OperationRiskBlockersSection
            items={riskBlockers}
            openCount={riskBlockers.filter((r) => r.status === "open").length}
            operationId={op.id}
            canWrite={canWrite}
          />
          {/* Badge é o total real (count); as listas têm limit 20 cada — sem
              esta nota, badge > itens visíveis parece dado perdido. */}
          {meetingsCount + decisionsCount >
            meetings.length + decisions.length && (
            <p className="font-mono text-[10px] uppercase tracking-wider text-mute mt-2">
              Mostrando os {meetings.length + decisions.length} registros mais
              recentes de {meetingsCount + decisionsCount}
            </p>
          )}
        </>
      )}

      {tab === "anexos" && (
        <AttachmentsSection
          attachments={attachments}
          operationId={op.id}
          isAdmin={isAdmin}
        />
      )}

      {tab === "sla" && (
        <SLASection
          incidents={incidents}
          openCount={openIncidentsCount}
          op={{
            response_hours: op.responseHours,
            resolution_hours: op.resolutionHours,
          }}
          operationId={op.id}
          canWrite={canWrite}
        />
      )}

      {tab === "interno" && showAreaTab && (
        <AreaTasksSection
          tasks={areaTasks}
          operationId={op.id}
          isAdmin={isAdmin}
          canCreate={canCreateAreaTask}
        />
      )}

      {tab === "custos" && isAdmin && costsBreakdown && (
        <>
          <Suspense fallback={null}>
            <CostSavedBanner />
          </Suspense>
          <CostsTab
            operationId={op.id}
            snapshot={costsBreakdown}
            monthlyRecurringRevenue={op.monthlyRecurringRevenue}
          />
        </>
      )}

      {tab === "publico" && (
        <PublicLinksSection
          links={publicLinks}
          operationId={op.id}
          baseUrl={baseUrl}
          isAdmin={isAdmin}
        />
      )}

      {tab === "cofre" && !canAccessVault && (
        <ClientVaultAccessGate clientId={op.client.id} access={vaultAccess} />
      )}

      {tab === "cofre" && canAccessVault && vaultPage && (
        <>
          {vaultPage.kind === "blocked" ? (
            <ClientVaultAccessGate
              clientId={op.client.id}
              access={vaultPage.access}
              {...(vaultPage.loadError
                ? { loadError: vaultPage.loadError }
                : {})}
            />
          ) : (
            <ClientVaultSection
              clientId={op.client.id}
              credentials={vaultPage.credentials}
              auditLogs={vaultPage.auditLogs}
              vaultContextOperationId={op.id}
            />
          )}
        </>
      )}
    </>
  );
}
