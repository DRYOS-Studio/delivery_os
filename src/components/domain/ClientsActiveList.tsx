import { ClientsTable } from "@/components/domain/ClientsTable";
import { getClientFinancialSummariesForClients } from "@/lib/db/queries/client-financial-summary";
import type { ClientListItem } from "@/lib/db/queries/clients";

export async function ClientsActiveList({
  clients,
  hasSearch,
  isAdmin,
}: {
  clients: ClientListItem[];
  hasSearch: boolean;
  isAdmin: boolean;
}) {
  const financialByClientId =
    isAdmin && clients.length > 0
      ? await getClientFinancialSummariesForClients(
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