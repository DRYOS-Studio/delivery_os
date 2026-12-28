import type { PublicFrenteProgress } from "@/lib/db/queries/public-portal-dto";
import { relativeFromNow } from "@/lib/utils/date";

export function PublicResumoFrentesProgress({
  frentes,
}: {
  frentes: PublicFrenteProgress[];
}): React.JSX.Element {
  if (frentes.length === 0) return <></>;

  return (
    <section className="mb-10">
      <h2
        className="font-display text-xl sm:text-2xl font-semibold text-ink mb-4"
        style={{ letterSpacing: "-0.02em" }}
      >
        Andamento das frentes ativas
      </h2>
      <ul className="space-y-3">
        {frentes.map((f) => (
          <li
            key={f.id}
            className="bg-card border border-line rounded-lg p-5 space-y-2"
          >
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h3 className="font-display text-base font-semibold text-ink break-words">
                {f.name}
              </h3>
              <span className="font-mono text-[10px] uppercase tracking-wide text-sage-deep">
                {f.phaseLabel}
              </span>
            </div>
            <p className="text-sm text-ink-soft whitespace-pre-wrap break-words">
              {f.actionableStatus}
            </p>
            <p className="font-mono text-[10px] text-mute-soft">
              Atualizado {relativeFromNow(f.actionableStatusSince)}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}