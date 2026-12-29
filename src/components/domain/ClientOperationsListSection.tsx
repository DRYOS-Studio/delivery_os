import { MobileListItem } from "@/components/ui/MobileListItem";
import { Pill } from "@/components/ui/Pill";
import type { OperationCardData } from "@/lib/db/queries/operations";
import {
  statusLabel,
  statusPillVariant,
} from "@/lib/utils/operation-status";

type Props = {
  operations: OperationCardData[];
  loadFailed?: boolean;
};

export function ClientOperationsListSection({
  operations,
  loadFailed = false,
}: Props) {
  return (
    <section className="mb-7">
      <h2 className="font-display text-lg font-semibold text-ink mb-4">
        Operações
      </h2>
      {loadFailed ? (
        <p className="text-sm text-mute">
          Não foi possível carregar as operações. Tente de novo em instantes.
        </p>
      ) : operations.length === 0 ? (
        <p className="text-sm text-mute">Sem operação</p>
      ) : (
        <ul className="bg-card border border-line rounded shadow-sm overflow-hidden">
          {operations.map((op) => (
            <MobileListItem
              key={op.id}
              href={`/operations/${op.id}`}
              title={op.operationName}
              pills={
                <Pill variant={statusPillVariant(op.status)}>
                  {statusLabel(op.status)}
                </Pill>
              }
            />
          ))}
        </ul>
      )}
    </section>
  );
}