import Link from "next/link";
import { Avatar } from "@/components/ui/Avatar";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { StalenessPill } from "@/components/ui/StalenessPill";
import {
  HOME_FRENTE_STALENESS_DAYS,
  type FrenteAttentionItem,
} from "@/lib/db/queries/frentes";
import { formatCycleTypeShort } from "@/lib/utils/cycle-type";
import { getInitials } from "@/lib/utils/initials";

function truncate(s: string, n = 80): string {
  const cleaned = s.trim().replace(/\s+/g, " ");
  return cleaned.length <= n ? cleaned : `${cleaned.slice(0, n)}…`;
}

export function FrentesAttentionSection({
  frentes,
  totalStaleCount,
}: {
  frentes: FrenteAttentionItem[];
  totalStaleCount: number;
}): React.JSX.Element | null {
  if (totalStaleCount === 0) {
    return null;
  }

  return (
    <section className="mb-8">
      <h2 className="font-display text-lg text-ink font-semibold mb-4">
        Frentes sem atualização há {HOME_FRENTE_STALENESS_DAYS}+ dias (
        {totalStaleCount})
      </h2>

      <ul className="space-y-2">
        {frentes.map((f) => (
          <li key={f.id}>
            <Card>
              <div className="flex items-start gap-3">
                <Avatar
                  size="sm"
                  initials={
                    f.responsible ? getInitials(f.responsible.name) : "?"
                  }
                  color={f.responsible ? "oak" : "sage-deep"}
                />
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Link
                      href={`/operations/${f.operation.id}/frentes/${f.id}`}
                      className="font-display text-base font-semibold text-ink hover:underline"
                    >
                      {f.name}
                    </Link>
                    <Pill variant="oak">
                      {formatCycleTypeShort(f.cycleType)}
                    </Pill>
                    <StalenessPill since={f.actionableStatusSince} />
                  </div>
                  <p className="font-mono text-[11px] text-mute">
                    <Link
                      href={`/operations/${f.operation.id}`}
                      className="hover:underline"
                    >
                      {f.operation.name}
                    </Link>{" "}
                    · {f.client.name}
                    {f.responsible && <> · {f.responsible.name}</>}
                  </p>
                  <p className="text-sm text-ink-soft line-clamp-2">
                    {truncate(f.actionableStatus, 120)}
                  </p>
                </div>
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
