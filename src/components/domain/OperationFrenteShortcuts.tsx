import Link from "next/link";
import { Pill } from "@/components/ui/Pill";
import type { FrenteListItem } from "@/lib/db/queries/operations";

export function OperationFrenteShortcuts({
  frentes,
  operationId,
}: {
  frentes: FrenteListItem[];
  operationId: string;
}): React.JSX.Element | null {
  if (frentes.length === 0) return null;

  return (
    <nav
      className="flex flex-wrap items-center gap-2 mb-7 -mt-3"
      aria-label="Atalhos para Frentes"
    >
      {frentes.map((f) => (
        <Link
          key={f.id}
          href={`/operations/${operationId}/frentes/${f.id}`}
          className="inline-flex items-center gap-2 rounded-pill border border-line bg-cream-paper px-3 py-1.5 text-sm text-ink hover:border-oak hover:text-oak transition-colors"
        >
          <span className="font-medium truncate max-w-[14rem]">{f.name}</span>
          {f.openTasksCount > 0 ? (
            <Pill variant="sage">{f.openTasksCount}</Pill>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}