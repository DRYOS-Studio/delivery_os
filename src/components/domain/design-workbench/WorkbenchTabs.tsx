"use client";

import { useState } from "react";
import { cn } from "@/lib/utils/cn";

export type WorkbenchTab = { id: string; label: string; column: "main" | "side"; content: React.ReactNode };

/**
 * Celular: abas (uma seção por vez). Desktop (lg+): duas colunas com tudo visível —
 * briefing/entregas à esquerda, revisão/conversa/atividade à direita. Cada seção é
 * renderizada uma única vez (sem duplicar formulários).
 */
export function WorkbenchTabs({ tabs }: { tabs: WorkbenchTab[] }): React.JSX.Element {
  const [active, setActive] = useState(tabs[0]?.id ?? "");
  const section = (t: WorkbenchTab) => (
    <section
      key={t.id}
      id={`bancada-${t.id}`}
      role="tabpanel"
      aria-labelledby={`bancada-tab-${t.id}`}
      className={cn("min-w-0 space-y-3", active === t.id ? "block" : "hidden", "lg:block")}
    >
      {t.content}
    </section>
  );
  return (
    <div className="min-w-0">
      <div role="tablist" aria-label="Seções da bancada" className="lg:hidden flex gap-1 overflow-x-auto border-b border-line mb-4">
        {tabs.map((t) => (
          <button
            key={t.id}
            id={`bancada-tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={active === t.id}
            aria-controls={`bancada-${t.id}`}
            onClick={() => setActive(t.id)}
            className={cn(
              "shrink-0 px-3 py-2 text-xs font-medium border-b-2 -mb-px",
              active === t.id ? "border-oak text-oak" : "border-transparent text-mute",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-6">
        <div className="min-w-0 space-y-6">{tabs.filter((t) => t.column === "main").map(section)}</div>
        <div className="min-w-0 space-y-6">{tabs.filter((t) => t.column === "side").map(section)}</div>
      </div>
    </div>
  );
}
