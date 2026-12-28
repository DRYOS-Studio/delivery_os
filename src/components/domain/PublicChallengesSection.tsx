import { Pill, type PillVariant } from "@/components/ui/Pill";
import { resolveVillainIcon } from "@/lib/constants/villain-icons";
import type { PublicVillainChallenge } from "@/lib/db/queries/public-portal-dto";
import { SEVERITY_LABEL, SEVERITY_VARIANT } from "@/lib/utils/severity";

const VARIANT_BG: Record<PillVariant, string> = {
  neutral: "bg-surface text-mute",
  oak: "bg-oak-50 text-oak",
  sage: "bg-sage-bg text-sage-deep",
  ok: "bg-ok-bg text-ok",
  warning: "bg-warning-bg text-warning",
  critical: "bg-critical-bg text-critical",
};

function pickHighlight(
  items: PublicVillainChallenge[],
): PublicVillainChallenge | null {
  const withProgress = items.filter((v) => v.progressPct > 0);
  if (withProgress.length === 0) return null;
  return withProgress[0] ?? null;
}

export function PublicChallengesSection({
  items,
}: {
  items: PublicVillainChallenge[];
}): React.JSX.Element {
  if (items.length === 0) return <></>;

  const highlight = pickHighlight(items);

  return (
    <section className="mb-12">
      <h2
        className="font-display text-xl sm:text-2xl font-semibold text-ink mb-4"
        style={{ letterSpacing: "-0.02em" }}
      >
        Desafios que estamos resolvendo
      </h2>

      {highlight && (
        <div
          className="mb-6 rounded-lg px-5 py-4 sm:px-6 flex flex-wrap items-center gap-3"
          style={{
            background:
              "linear-gradient(135deg, var(--color-oak) 0%, #2a4d39 100%)",
          }}
        >
          <span className="font-display text-lg sm:text-xl font-semibold text-bg break-words">
            {highlight.name}:{" "}
            <span className="text-sage">{highlight.progressPct}% resolvido</span>
          </span>
        </div>
      )}

      <div className="flex flex-col gap-4">
        {items.map((item) => {
          const Icon = resolveVillainIcon(item.iconName);
          const villainVariant =
            (item.pillVariant as PillVariant) ?? "neutral";
          return (
            <article
              key={item.id}
              className="bg-card border border-line rounded-lg p-5 sm:p-6 grid items-center gap-4 sm:gap-5 grid-cols-1 sm:[grid-template-columns:72px_1fr_auto]"
            >
              <div
                className={`w-16 h-16 sm:w-[72px] sm:h-[72px] rounded flex items-center justify-center ${VARIANT_BG[villainVariant]}`}
              >
                <Icon className="w-9 h-9" strokeWidth={1.5} />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <h3
                    className="font-display text-lg sm:text-xl font-bold text-ink break-words"
                    style={{ letterSpacing: "-0.02em" }}
                  >
                    {item.name}
                  </h3>
                  <Pill variant={SEVERITY_VARIANT[item.initialSeverity]}>
                    Prioridade no início:{" "}
                    {SEVERITY_LABEL[item.initialSeverity]}
                  </Pill>
                </div>
                <p className="text-sm leading-relaxed text-ink-soft whitespace-pre-wrap mb-3 break-words">
                  {item.narrative}
                </p>
                <div className="h-1.5 rounded-pill overflow-hidden bg-surface">
                  <div
                    className="h-full rounded-pill transition-all"
                    style={{
                      width: `${item.progressPct}%`,
                      background:
                        "linear-gradient(90deg, var(--color-oak) 0%, var(--color-sage) 100%)",
                    }}
                  />
                </div>
              </div>

              <div className="text-center sm:text-right">
                <ProgressLabel value={item.progressPct} />
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function ProgressLabel({ value }: { value: number }): React.JSX.Element {
  return (
    <>
      <div
        className="font-display font-bold leading-none text-sage-deep text-2xl sm:text-3xl"
        style={{ letterSpacing: "-0.035em" }}
      >
        {value}%
      </div>
      <div className="font-mono text-[10px] uppercase tracking-wide text-mute">
        resolvido
      </div>
    </>
  );
}