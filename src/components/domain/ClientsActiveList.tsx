import { Suspense } from "react";
import { ClientsTable } from "@/components/domain/ClientsTable";
import { loadEnrichedClientFinancialSummaries } from "@/lib/client-financial/load-enriched-client-financial-summaries";
import type { ClientListItem } from "@/lib/db/queries/clients";

type ListProps = {
  clients: ClientListItem[];
  hasSearch: boolean;
  isAdmin: boolean;
};

/** Lista imediata; colunas financeiras do admin entram no mesmo Suspense sem bloquear o fallback. */
export function ClientsActiveList(props: ListProps) {
  return (
    <Suspense
      fallback={
        <ClientsTable
          clients={props.clients}
          hasSearch={props.hasSearch}
          isAdmin={props.isAdmin}
        />
      }
    >
      <ClientsActiveListWithFinancial {...props} />
    </Suspense>
  );
}

async function ClientsActiveListWithFinancial({
  clients,
  hasSearch,
  isAdmin,
}: ListProps) {
  const financialByClientId =
    isAdmin && clients.length > 0
      ? await loadEnrichedClientFinancialSummaries(
          clients.map((c) => c.id),
          { includeCac: true },
        )
      : undefined;

  return (
    <ClientsTable
      clients={clients}
      hasSearch={hasSearch}
      isAdmin={isAdmin}
      {...(financialByClientId ? { financialByClientId } : {})}
    />
  );
}

export function ClientsActiveListSkeleton() {
  return (
    <div className="animate-pulse space-y-2" aria-busy="true">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="h-14 bg-surface rounded border border-line" />
      ))}
    </div>
  );
}