import Link from "next/link";
import { Pill } from "@/components/ui/Pill";
import type { OperationCardData } from "@/lib/db/queries/operations";
import {
  statusLabel,
  statusPillVariant,
} from "@/lib/utils/operation-status";

type Props = {
  operations: OperationCardData[];
};

export function HomeCriticalOperations({ operations }: Props) {
  const critical = operations.filter((o) => o.status === "janela_critica");
  if (critical.length === 0) return null;

  return (
    <section className="mb-8">
      <h2 className="font-display text-lg text-ink font-semibold mb-4">
        Operações em janela crítica
      </h2>
      <ul className="bg-card border border-line rounded shadow-sm overflow-hidden divide-y divide-line">
        {critical.map((op) => (
          <li key={op.id}>
            <Link
              href={`/operations/${op.id}`}
              className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface/50"
            >
              <div className="min-w-0">
                <p className="font-display text-base font-semibold text-ink truncate">
                  {op.clientName}
                </p>
                <p className="font-mono text-[11px] text-mute truncate">
                  {op.operationName}
                </p>
              </div>
              <Pill variant={statusPillVariant(op.status)} className="shrink-0">
                {statusLabel(op.status)}
              </Pill>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}