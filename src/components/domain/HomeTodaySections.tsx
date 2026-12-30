import { Plus } from "lucide-react";
import Link from "next/link";
import { FrentesAttentionSection } from "@/components/domain/FrentesAttentionSection";
import { HomeCriticalOperations } from "@/components/domain/HomeCriticalOperations";
import { HomeFinanceKpisDisplay } from "@/components/domain/HomeFinanceKpis";
import { HomeMyQueue } from "@/components/domain/HomeMyQueue";
import { HomeGoogleAgendaSection } from "@/components/domain/HomeGoogleAgendaSection";
import { HomeWaitingClient } from "@/components/domain/HomeWaitingClient";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { loadHomeTodayTasks } from "@/lib/db/queries/home-today";
import {
  countHomeStaleFrentes,
  listFrentesNeedingAttention,
} from "@/lib/db/queries/frentes";
import { loadDreCompetenceSummary } from "@/lib/db/queries/dre-competence-summary";
import { loadRealCashFlowSummary } from "@/lib/db/queries/real-cash-flow-summary";
import { getActiveOperations } from "@/lib/db/queries/operations";
import {
  homeGreetingLine,
  homeTodayYmd,
} from "@/lib/home/home-greeting";
import { homeActionSubtitle } from "@/lib/home/home-queue";
import { loadGoogleCalendarAgenda } from "@/lib/google-calendar/load-agenda";

const NAME_OVERRIDES: Record<string, string> = {
  "rafaelemeth@gmail.com": "Rafael",
};

function nameFromEmail(email: string | null | undefined): string {
  if (!email) return "";
  const override = NAME_OVERRIDES[email.toLowerCase()];
  if (override) return override;
  const prefix = email.split("@")[0] ?? "";
  return prefix.charAt(0).toUpperCase() + prefix.slice(1);
}

export function HomeTodayHeaderSkeleton() {
  return (
    <PageHeader
      title="Hoje"
      subtitle="Carregando sua fila…"
    />
  );
}

export async function HomeTodayHeader({
  isAdmin,
  personId,
  userEmail,
}: {
  isAdmin: boolean;
  personId: string | null;
  userEmail: string | null | undefined;
}) {
  const taskData = await loadHomeTodayTasks(isAdmin, personId);
  const greeting = homeGreetingLine(nameFromEmail(userEmail));
  const subtitle = homeActionSubtitle(taskData.queueCounts, greeting);

  return (
    <PageHeader
      title="Hoje"
      subtitle={subtitle}
      actions={
        isAdmin ? (
          <Link href="/operations/new">
            <Button variant="sage">
              <Plus className="w-4 h-4" strokeWidth={1.75} />
              Nova operação
            </Button>
          </Link>
        ) : null
      }
    />
  );
}

export async function HomeFinanceKpisSection({
  isAdmin,
  personId,
  asOf,
  competenceYm,
}: {
  isAdmin: boolean;
  personId: string | null;
  asOf: string;
  competenceYm: string;
}) {
  if (!isAdmin) return null;
  try {
    const [cashFlow, dre, taskData] = await Promise.all([
      loadRealCashFlowSummary(asOf),
      loadDreCompetenceSummary(competenceYm),
      loadHomeTodayTasks(isAdmin, personId),
    ]);
    return (
      <HomeFinanceKpisDisplay
        cashFlow={cashFlow}
        dre={dre}
        overdueCount={taskData.queueCounts.overdue}
      />
    );
  } catch {
    return null;
  }
}

export function HomeTodayBodySkeleton() {
  return (
    <div className="mt-8 max-w-3xl flex flex-col animate-pulse space-y-6">
      <div className="h-32 bg-surface rounded border border-line" />
      <div className="h-24 bg-surface rounded border border-line" />
    </div>
  );
}

export async function HomeTodayBody({
  isAdmin,
  personId,
}: {
  isAdmin: boolean;
  personId: string | null;
}) {
  const today = homeTodayYmd();
  const [taskData, operations, attentionFrentes, staleFrenteCount, googleAgenda] =
    await Promise.all([
      loadHomeTodayTasks(isAdmin, personId),
      getActiveOperations({ deliveryOnly: true }),
      listFrentesNeedingAttention(),
      countHomeStaleFrentes(),
      loadGoogleCalendarAgenda(today),
    ]);

  return (
    <div className="mt-8 max-w-3xl flex flex-col">
      <HomeGoogleAgendaSection agenda={googleAgenda} />
      <HomeMyQueue
        queue={taskData.queue}
        missingPersonLink={taskData.missingPersonLink}
        today={today}
      />
      <HomeWaitingClient
        tasks={taskData.waitingClient}
        totalCount={taskData.queueCounts.waitingClient}
        stalledLabelByTaskId={taskData.stalledLabelByTaskId}
        today={today}
        isAdmin={isAdmin}
      />
      <HomeCriticalOperations operations={operations} />
      <FrentesAttentionSection
        frentes={attentionFrentes}
        totalStaleCount={staleFrenteCount}
      />
      <p className="mt-2">
        <Link
          href="/operations"
          className="font-mono text-xs text-oak hover:underline"
        >
          {isAdmin ? "Ver todas as operações" : "Ver minhas operações"}
        </Link>
      </p>
      <span className="sr-only">{today}</span>
    </div>
  );
}