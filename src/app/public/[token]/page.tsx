import { notFound } from "next/navigation";
import { after } from "next/server";
import { PublicAttachmentsList } from "@/components/domain/PublicAttachmentsList";
import { PublicChallengesSection } from "@/components/domain/PublicChallengesSection";
import { PublicDeliveriesList } from "@/components/domain/PublicDeliveriesList";
import { PublicFrentesList } from "@/components/domain/PublicFrentesList";
import { PublicHero } from "@/components/domain/PublicHero";
import { PublicNextMovesList } from "@/components/domain/PublicNextMovesList";
import { PublicPortalHeader } from "@/components/domain/PublicPortalHeader";
import { PublicResumoFrentesProgress } from "@/components/domain/PublicResumoFrentesProgress";
import { PublicSLAList } from "@/components/domain/PublicSLAList";
import { PublicTeamGrid } from "@/components/domain/PublicTeamGrid";
import { PublicTimeline } from "@/components/domain/PublicTimeline";
import { PublicWaitingOnYou } from "@/components/domain/PublicWaitingOnYou";
import { TabsNav } from "@/components/ui/TabsNav";
import { loadPublicPortalData } from "@/lib/public-portal/load-public-portal-data";
import { buildVisiblePublicTabs } from "@/lib/public-portal/public-tabs";
import {
  getPublicLinkByToken,
  touchPublicLinkAccess,
} from "@/lib/db/queries/publicLinks";
import { getCurrentPeriod } from "@/lib/utils/period";

export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { token } = await params;
  if (!UUID_RE.test(token)) notFound();

  const { tab: tabRaw } = await searchParams;

  const link = await getPublicLinkByToken(token);
  if (!link) notFound();

  after(() => touchPublicLinkAccess(link.id));

  const period = getCurrentPeriod();
  const loaded = await loadPublicPortalData(
    link.operationId,
    tabRaw,
    period,
  );
  if (!loaded) notFound();

  const { header, presence, activeTab, payload } = loaded;
  const tabs = buildVisiblePublicTabs(presence);
  const showTabs = tabs.length > 1;

  return (
    <>
      {activeTab === "visao" ? (
        <PublicPortalHeader header={header} />
      ) : (
        <PublicHero header={header} />
      )}

      {showTabs && (
        <TabsNav
          tabs={tabs}
          activeTab={activeTab}
          basePath={`/public/${token}`}
        />
      )}

      {payload.tab === "visao" && (
        <>
          <PublicWaitingOnYou tasks={payload.resumo.waitingOnYou} />
          <PublicResumoFrentesProgress
            frentes={payload.resumo.frentesProgress}
          />
          <PublicDeliveriesList
            items={payload.resumo.monthDeliveries}
            title={payload.resumo.monthDeliveriesTitle}
          />
          <PublicNextMovesList items={payload.resumo.nextSteps} />
          <PublicChallengesSection items={payload.resumo.challenges} />
          <PublicTeamGrid people={payload.resumo.team} />
        </>
      )}

      {payload.tab === "frentes" && (
        <PublicFrentesList frentes={payload.frentes} />
      )}

      {payload.tab === "eventos" && (
        <PublicTimeline
          meetings={payload.meetings}
          decisions={payload.decisions}
        />
      )}

      {payload.tab === "anexos" && (
        <PublicAttachmentsList
          attachments={payload.attachments}
          token={token}
        />
      )}

      {payload.tab === "sla" && (
        <PublicSLAList
          incidents={payload.incidents}
          op={{
            response_hours: payload.sla.responseHours,
            resolution_hours: payload.sla.resolutionHours,
          }}
        />
      )}
    </>
  );
}