import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import type { PublicFrenteProgress } from "@/lib/db/queries/public-portal-dto";
import { relativeFromNow } from "@/lib/utils/date";

export function PublicFrentesList({
  frentes,
}: {
  frentes: PublicFrenteProgress[];
}): React.JSX.Element {
  if (frentes.length === 0) return <></>;

  return (
    <section className="mb-9">
      <h2 className="font-display text-lg text-ink font-semibold mb-4">
        Andamento
      </h2>
      <ul className="space-y-2">
        {frentes.map((f) => (
          <li key={f.id}>
            <Card>
              <div className="space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-display text-base font-semibold text-ink break-words">
                    {f.name}
                  </span>
                  <Pill variant="sage">{f.phaseLabel}</Pill>
                </div>
                <p className="text-sm text-ink-soft whitespace-pre-wrap break-words">
                  {f.actionableStatus}
                </p>
                <p className="font-mono text-[10px] text-mute-soft">
                  Atualizado {relativeFromNow(f.actionableStatusSince)}
                </p>
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
