import { Trophy } from "lucide-react";
import type { PublicQuickWinDelivery } from "@/lib/db/queries/public-portal-dto";
import { resolveVillainIcon } from "@/lib/constants/villain-icons";
import { Pill } from "@/components/ui/Pill";
import { formatDateBR } from "@/lib/utils/date";

export function PublicDeliveriesList({
  items,
  title,
}: {
  items: PublicQuickWinDelivery[];
  title: string;
}): React.JSX.Element {
  if (items.length === 0) return <></>;

  return (
    <section className="mb-10">
      <h2
        className="font-display text-xl sm:text-2xl font-semibold text-ink mb-4"
        style={{ letterSpacing: "-0.02em" }}
      >
        {title}
      </h2>
      <div
        className="grid gap-4"
        style={{
          gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 280px), 1fr))",
        }}
      >
        {items.map((qw) => (
          <article
            key={qw.id}
            className="bg-card border border-line rounded-lg p-6 transition-all hover:border-sage hover:shadow-md min-w-0"
          >
            <header className="flex items-center justify-between mb-3 gap-2">
              <div className="w-9 h-9 rounded bg-sage-bg flex items-center justify-center text-sage-deep shrink-0">
                <Trophy className="w-5 h-5" strokeWidth={1.75} />
              </div>
              <span className="font-mono text-[11px] text-mute shrink-0">
                {formatDateBR(qw.happenedAt)}
              </span>
            </header>
            <h3
              className="font-display text-lg font-semibold text-ink mb-2 leading-tight break-words"
              style={{ letterSpacing: "-0.015em" }}
            >
              {qw.title}
            </h3>
            {qw.description && (
              <p className="text-[13px] text-ink-soft leading-relaxed mb-3 whitespace-pre-wrap break-words">
                {qw.description}
              </p>
            )}
            {qw.impacts.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap pt-3 border-t border-line">
                {qw.impacts.map((imp) => {
                  const Icon = resolveVillainIcon(imp.villainIconName);
                  return (
                    <Pill key={imp.id} variant="sage">
                      <Icon className="w-3 h-3" strokeWidth={1.75} />
                      {imp.villainName} +{imp.impactPct}%
                    </Pill>
                  );
                })}
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}