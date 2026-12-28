import { Pill } from "@/components/ui/Pill";
import type { PublicOperationHeader } from "@/lib/db/queries/public-portal-dto";
import {
  publicPortalStatusLabel,
  publicPortalStatusVariant,
} from "@/lib/public-portal/client-operation-status";

export function PublicPortalHeader({
  header,
}: {
  header: PublicOperationHeader;
}): React.JSX.Element {
  return (
    <header className="mb-8">
      <div className="flex items-center gap-2.5 mb-6">
        <div className="w-9 h-9 rounded bg-oak text-bg font-display font-semibold flex items-center justify-center text-sm shrink-0">
          D
        </div>
        <div className="flex flex-col leading-tight min-w-0">
          <span className="font-display text-base font-semibold text-ink">
            DRYOS Studio
          </span>
          <span className="font-mono text-[10px] text-mute uppercase tracking-wide truncate">
            Portal do cliente
          </span>
        </div>
      </div>
      <p className="font-mono text-[10px] uppercase tracking-wider text-mute mb-2">
        {header.clientName}
      </p>
      <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink leading-tight mb-3 break-words">
        {header.name}
      </h1>
      <Pill variant={publicPortalStatusVariant(header.status)} showDot>
        {publicPortalStatusLabel(header.status)}
      </Pill>
    </header>
  );
}