import Link from "next/link";
import { Pill } from "@/components/ui/Pill";
import type { OperationStatusChipCounts } from "@/lib/operations/operations-list-status";
import { cn } from "@/lib/utils/cn";
import type { StatusFilter } from "@/lib/utils/status-filter";

type Props = {
  counts: OperationStatusChipCounts;
  active: StatusFilter;
  searchQuery?: string;
};

const TABS: ReadonlyArray<{
  key: keyof OperationStatusChipCounts;
  label: string;
}> = [
  { key: "todas", label: "Todas" },
  { key: "em_construcao", label: "Em construção" },
  { key: "em_operacao", label: "Em operação" },
  { key: "janela_critica", label: "Janela crítica" },
];

function hrefFor(
  key: keyof OperationStatusChipCounts,
  searchQuery?: string,
): string {
  const params = new URLSearchParams();
  const q = searchQuery?.trim();
  if (q) params.set("q", q);
  if (key !== "todas") params.set("status", key);
  const qs = params.toString();
  return qs ? `/operations?${qs}` : "/operations";
}

export function OperationsStatusTabs({ counts, active, searchQuery }: Props) {
  const visible = TABS.filter((tab) => counts[tab.key] > 0);
  if (visible.length <= 1) return null;

  return (
    <div className="flex flex-wrap gap-2 mb-5">
      {visible.map((tab) => {
        const isActive = active === tab.key;
        return (
          <Link
            key={tab.key}
            href={hrefFor(tab.key, searchQuery)}
            scroll={false}
            className={cn(
              "inline-flex items-center gap-2 px-3 py-1.5 rounded-pill text-sm font-medium transition-colors",
              isActive
                ? "bg-card text-ink border border-line-strong"
                : "bg-transparent text-mute hover:text-ink",
            )}
          >
            <span>{tab.label}</span>
            <Pill variant="neutral">{counts[tab.key]}</Pill>
          </Link>
        );
      })}
    </div>
  );
}