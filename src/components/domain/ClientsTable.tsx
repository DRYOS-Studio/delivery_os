import Link from "next/link";
import { FinancialValue } from "@/components/financial-privacy/FinancialValue";
import { Button } from "@/components/ui/Button";
import { ClickableTableBodyRow } from "@/components/ui/ClickableTableBodyRow";
import { MobileListItem } from "@/components/ui/MobileListItem";
import { Pill } from "@/components/ui/Pill";
import { ClientFinancialCompact } from "@/components/domain/ClientFinancialCompact";
import { RecurringMarginListIndicators } from "@/components/domain/RecurringMarginListIndicators";
import { toRecurringMarginListDisplay } from "@/lib/client-financial/recurring-margin-list-display";
import type { EnrichedClientFinancialSummary } from "@/lib/client-financial/enriched-client-financial-types";
import type { ClientListItem } from "@/lib/db/queries/clients";
import {
  clientJourneyLabel,
  clientJourneyVariant,
} from "@/lib/utils/client-journey-status";

type Props = {
  clients: ClientListItem[];
  hasSearch: boolean;
  isAdmin?: boolean;
  financialByClientId?: Map<string, EnrichedClientFinancialSummary>;
};

export function ClientsTable({
  clients,
  hasSearch,
  isAdmin = true,
  financialByClientId,
}: Props) {
  if (clients.length === 0) {
    return (
      <div className="text-center py-14 border border-line rounded bg-card">
        {hasSearch ? (
          <>
            <p className="font-display text-lg text-mute">
              Nenhum Cliente para essa busca.
            </p>
            <Link
              href="/clients"
              className="inline-block mt-3 font-mono text-xs text-oak hover:underline"
            >
              limpar busca
            </Link>
          </>
        ) : isAdmin ? (
          <>
            <p className="font-display text-lg text-mute">
              Nenhum Cliente cadastrado.
            </p>
            <Link href="/clients/new" className="inline-block mt-4">
              <Button variant="sage">Novo cliente</Button>
            </Link>
          </>
        ) : (
          <>
            <p className="font-display text-lg text-mute">
              Você ainda não vê nenhum Cliente.
            </p>
            <p className="font-mono text-xs text-mute mt-2">
              Clientes aparecem aqui quando você é atribuído a uma Operação
              deles.
            </p>
          </>
        )}
      </div>
    );
  }

  return (
    <>
      {/* Mobile: card list */}
      <ul className="md:hidden bg-card border border-line rounded shadow-sm overflow-hidden">
        {clients.map((c) => (
          <MobileListItem
            key={c.id}
            href={`/clients/${c.id}`}
            title={c.name}
            pills={
              <>
                <Pill variant={clientJourneyVariant(c.journeyStatus)}>
                  {clientJourneyLabel(c.journeyStatus)}
                </Pill>
                <ActiveOperationsPill count={c.operationsActive} />
              </>
            }
            meta={
              isAdmin && financialByClientId?.get(c.id)
                ? (() => {
                    const f = financialByClientId.get(c.id)!;
                    return (
                      <ClientFinancialCompact
                        mrrTotal={f.mrrTotal}
                        ltvReceived={f.ltvReceived}
                        internalMonthlyCost={f.internalMonthlyCost}
                        recurringMargin={toRecurringMarginListDisplay(
                          f.recurringMargin,
                        )}
                        contractMrrMismatch={f.contractMrrMismatch}
                      />
                    );
                  })()
                : undefined
            }
          />
        ))}
      </ul>

      {/* Desktop: table */}
      <div className="hidden md:block bg-card border border-line rounded shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line">
              <Th>Nome</Th>
              <Th>Jornada</Th>
              <Th>Operações ativas</Th>
              {isAdmin && financialByClientId && (
                <>
                  <Th>MRR</Th>
                  <Th>Total recebido</Th>
                  <Th>Margem recorrente</Th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {clients.map((c) => (
              <ClickableTableBodyRow
                key={c.id}
                href={`/clients/${c.id}`}
                ariaLabel={`Abrir cliente ${c.name}`}
              >
                <Td className="font-medium text-ink">{c.name}</Td>
                <Td>
                  <Pill variant={clientJourneyVariant(c.journeyStatus)}>
                    {clientJourneyLabel(c.journeyStatus)}
                  </Pill>
                </Td>
                <Td>
                  <ActiveOperationsPill count={c.operationsActive} />
                </Td>
                {isAdmin && financialByClientId && (
                  <>
                    <Td className="font-mono text-xs text-ink">
                      <FinancialValue
                        kind="currency"
                        value={financialByClientId.get(c.id)?.mrrTotal ?? 0}
                      />
                    </Td>
                    <Td className="font-mono text-xs text-ink">
                      <FinancialValue
                        kind="currency"
                        value={financialByClientId.get(c.id)?.ltvReceived ?? 0}
                      />
                    </Td>
                    <Td className="font-mono text-xs text-ink">
                      <RecurringMarginListIndicators
                        margin={toRecurringMarginListDisplay(
                          financialByClientId.get(c.id)!.recurringMargin,
                        )}
                      />
                      {financialByClientId.get(c.id)?.contractMrrMismatch ? (
                        <span
                          className="text-warning ml-1"
                          title="Contrato ≠ MRR"
                        >
                          ⚠
                        </span>
                      ) : null}
                    </Td>
                  </>
                )}
              </ClickableTableBodyRow>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function ActiveOperationsPill({ count }: { count: number }) {
  if (count === 0) {
    return <Pill variant="warning">Sem operação</Pill>;
  }
  return <Pill variant="neutral">{count}</Pill>;
}

function Th({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <th
      className={`font-mono text-[10px] uppercase tracking-wide text-mute font-medium px-4 py-3 text-left ${className ?? ""}`}
    >
      {children}
    </th>
  );
}

function Td({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <td className={`px-4 py-3 ${className ?? ""}`}>{children}</td>;
}