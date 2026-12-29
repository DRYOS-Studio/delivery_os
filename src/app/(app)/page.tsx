import { Plus } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { FrentesAttentionSection } from "@/components/domain/FrentesAttentionSection";
import { HomeCriticalOperations } from "@/components/domain/HomeCriticalOperations";
import {
  HomeFinanceKpis,
  HomeFinanceKpisSkeleton,
} from "@/components/domain/HomeFinanceKpis";
import { HomeMyQueue } from "@/components/domain/HomeMyQueue";
import { HomeWaitingClient } from "@/components/domain/HomeWaitingClient";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { getProfile } from "@/lib/auth/server";
import { loadHomeTodayTasks } from "@/lib/db/queries/home-today";
import {
  countHomeStaleFrentes,
  listFrentesNeedingAttention,
} from "@/lib/db/queries/frentes";
import { getActiveOperations } from "@/lib/db/queries/operations";
import {
  homeGreetingLine,
  homeTodayYmd,
} from "@/lib/home/home-greeting";
import { homeActionSubtitle } from "@/lib/home/home-queue";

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

export default async function Page() {
  const profile = await getProfile();
  const isAdmin = profile?.role === "admin";
  const asOf = homeTodayYmd();
  const competenceYm = asOf.slice(0, 7);

  const [taskData, operations, attentionFrentes, staleFrenteCount] =
    await Promise.all([
      loadHomeTodayTasks({
        isAdmin,
        personId: profile?.personId ?? null,
      }),
      getActiveOperations({ deliveryOnly: true }),
      listFrentesNeedingAttention(),
      countHomeStaleFrentes(),
    ]);

  const name = nameFromEmail(profile?.user.email);
  const greeting = homeGreetingLine(name);
  const subtitle = homeActionSubtitle(taskData.queueCounts, greeting);

  return (
    <>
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

      {isAdmin ? (
        <Suspense fallback={<HomeFinanceKpisSkeleton />}>
          <HomeFinanceKpis
            asOf={asOf}
            competenceYm={competenceYm}
            overdueCount={taskData.queueCounts.overdue}
          />
        </Suspense>
      ) : null}

      <div className="mt-8 max-w-3xl flex flex-col">
        <HomeMyQueue
          queue={taskData.queue}
          missingPersonLink={taskData.missingPersonLink}
          today={asOf}
        />
        <HomeWaitingClient
          tasks={taskData.waitingClient}
          totalCount={taskData.queueCounts.waitingClient}
          stalledLabelByTaskId={taskData.stalledLabelByTaskId}
          today={asOf}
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
      </div>
    </>
  );
}