import { Pill } from "@/components/ui/Pill";
import type { PublicOperationHeader } from "@/lib/db/queries/public-portal-dto";
import {
  publicPortalStatusLabel,
  publicPortalStatusVariant,
} from "@/lib/public-portal/client-operation-status";

export function PublicHero({
  header,
}: {
  header: PublicOperationHeader;
}): React.JSX.Element {
  return (
    <section className="mb-8">
      <p className="font-mono text-[10px] uppercase tracking-wider text-mute mb-2">
        {header.clientName}
      </p>
      <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink leading-tight mb-3 break-words">
        {header.name}
      </h1>
      <Pill variant={publicPortalStatusVariant(header.status)} showDot>
        {publicPortalStatusLabel(header.status)}
      </Pill>
    </section>
  );
}
