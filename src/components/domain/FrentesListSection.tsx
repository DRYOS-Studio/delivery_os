import { Plus } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { StalenessPill } from "@/components/ui/StalenessPill";
import type { FrenteListItem } from "@/lib/db/queries/operations";
import { getInitials } from "@/lib/utils/initials";

function truncate(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

export function FrentesListSection({
  frentes,
  operationId,
  canWrite = true,
}: {
  frentes: FrenteListItem[];
  operationId: string;
  canWrite?: boolean;
}) {
  return (
    <section className="mb-9">
      <div className="flex items-center gap-2 mb-4">
        <h2 className="font-display text-lg text-ink font-semibold">Frentes</h2>
        <Pill variant="neutral">{frentes.length}</Pill>
        {canWrite && (
          <div className="ml-auto">
            <Link href={`/operations/${operationId}/frentes/new`}>
              <Button variant="sage" size="sm">
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                Nova Frente
              </Button>
            </Link>
          </div>
        )}
      </div>

      {frentes.length === 0 ? (
        <div className="bg-card border border-line rounded p-7 text-center">
          <p className="font-body text-sm text-mute mb-4">
            Nenhuma Frente nesta Operação.
          </p>
          {canWrite && (
            <Link href={`/operations/${operationId}/frentes/new`}>
              <Button variant="sage" size="sm">
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                Criar primeira Frente
              </Button>
            </Link>
          )}
        </div>
      ) : (
        <div className="bg-card border border-line rounded shadow-sm overflow-hidden">
          <ul>
            {frentes.map((f, idx) => {
              const href = `/operations/${operationId}/frentes/${f.id}`;
              return (
                <li
                  key={f.id}
                  className={idx !== frentes.length - 1 ? "border-b border-line" : ""}
                >
                  <Link
                    href={href}
                    className="flex flex-col gap-2 px-4 py-3 md:grid md:grid-cols-12 md:gap-3 md:items-center hover:bg-surface/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-oak focus-visible:-outline-offset-2"
                  >
                    <div className="md:col-span-4 font-medium text-ink flex flex-wrap items-center gap-2 min-w-0">
                      <span className="truncate">{f.name}</span>
                      <Pill variant={f.openTasksCount > 0 ? "sage" : "neutral"}>
                        {f.openTasksCount}
                        {f.openTasksCount === 1 ? " tarefa" : " tarefas"}
                      </Pill>
                    </div>
                    <div className="md:col-span-1 flex md:justify-center">
                      {f.responsibleName ? (
                        <Avatar
                          size="sm"
                          initials={getInitials(f.responsibleName)}
                          color="oak"
                          className="cursor-default"
                          aria-label={f.responsibleName}
                        />
                      ) : (
                        <span className="hidden md:inline font-mono text-[10px] text-mute-soft">
                          —
                        </span>
                      )}
                    </div>
                    <div className="md:col-span-7 font-body text-sm text-ink-soft min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="md:truncate">
                          {truncate(f.actionableStatus, 70)}
                        </span>
                        <StalenessPill since={f.actionableStatusSince} />
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}