import { notFound, redirect } from "next/navigation";
import { clientHubPathFromLegacyTab } from "@/lib/utils/client-hub-tabs";
import { ClientFinancialOverview } from "@/components/domain/ClientFinancialOverview";
import { ClientJourneyPanel } from "@/components/domain/ClientJourneyPanel";
import { ClientOperationsListSection } from "@/components/domain/ClientOperationsListSection";
import { getProfile } from "@/lib/auth/server";
import { clientJourneyContractGateCta } from "@/lib/client-intake/contract-gate";
import { getEnrichedClientFinancialSummary } from "@/lib/client-financial/load-enriched-client-financial-summaries";
import {
  getFinancialFormatters,
  type FinancialFormatters,
} from "@/lib/financial-privacy/formatters";
import { getClient } from "@/lib/db/queries/clients";
import { loadClientIntakeGateView } from "@/lib/db/queries/client-intake-gate";
import { getActiveOperations } from "@/lib/db/queries/operations";
import { pickOnboardingScheduleHref } from "@/lib/utils/client-onboarding-schedule";
import { createServer } from "@/lib/db/client";
import { logRouteError } from "@/lib/utils/log-route-error";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ClientVisaoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}): Promise<React.JSX.Element> {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const sp = searchParams ? await searchParams : undefined;
  const tabRaw = sp?.tab;
  const tab = Array.isArray(tabRaw) ? tabRaw[0] : tabRaw;
  const legacy = clientHubPathFromLegacyTab(id, tab);
  if (legacy && legacy !== `/clients/${id}`) redirect(legacy);
  const route = `/clients/${id}`;
  let client;
  try {
    client = await getClient(id);
  } catch (error) {
    logRouteError(route, error, { clientId: id, phase: "getClient" });
    throw error;
  }
  if (!client) notFound();
  let profile;
  try {
    profile = await getProfile();
  } catch (error) {
    logRouteError(route, error, { clientId: id, phase: "getProfile" });
    throw error;
  }
  const isAdmin = profile?.role === "admin";
  let operations;
  let financial;
  let ff: FinancialFormatters;
  try {
    [operations, financial, ff] = await Promise.all([
      getActiveOperations({ clientId: id, scope: "visivel" }),
      isAdmin
        ? getEnrichedClientFinancialSummary(id, { includeCac: true })
        : Promise.resolve(null),
      getFinancialFormatters(),
    ]);
  } catch (error) {
    logRouteError(route, error, { clientId: id, phase: "batch" });
    throw error;
  }

  let contractGateCta: { href: string; label: string } | null = null;
  if (
    isAdmin &&
    client.journey_status === "onboarding_pendente" &&
    !pickOnboardingScheduleHref(id, operations)
  ) {
    const supabase = await createServer();
    const gateView = await loadClientIntakeGateView(supabase, id);
    contractGateCta = clientJourneyContractGateCta(id, gateView);
  }

  return (
    <div className="space-y-7">
      <ClientJourneyPanel
        client={client}
        operations={operations}
        isAdmin={isAdmin}
        contractGateCta={contractGateCta}
      />
      {isAdmin && financial && (
        <ClientFinancialOverview
          clientId={id}
          financial={financial}
          financialHidden={ff.hidden}
        />
      )}
      {client.notes && (
        <div className="bg-sage-bg border-l-2 border-sage-deep px-4 py-3 rounded-sm">
          <p className="font-body text-sm text-ink-soft whitespace-pre-wrap">
            {client.notes}
          </p>
        </div>
      )}
      <ClientOperationsListSection operations={operations} />
    </div>
  );
}