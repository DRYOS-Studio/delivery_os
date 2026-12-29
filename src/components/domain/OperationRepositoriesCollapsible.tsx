"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { RepositoryLinksPanel } from "@/components/domain/RepositoryLinksPanel";
import type { RepositoryLinkRow } from "@/lib/db/queries/repository-links";

type Props = {
  count: number;
  scope: {
    kind: "operation";
    clientId: string;
    operationId: string;
  };
  displayLinks: RepositoryLinkRow[];
  manageableLinks: RepositoryLinkRow[];
  canManageLocal: boolean;
  hint?: string;
};

export function OperationRepositoriesCollapsible({
  count,
  scope,
  displayLinks,
  manageableLinks,
  canManageLocal,
  hint,
}: Props): React.JSX.Element {
  const [open, setOpen] = useState(false);

  return (
    <section className="mb-7 border border-line rounded bg-card overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center gap-2 px-4 py-3 text-left font-display text-base font-semibold text-ink hover:bg-surface/50"
      >
        <ChevronDown
          className={`w-4 h-4 shrink-0 text-mute transition-transform ${open ? "rotate-180" : ""}`}
          strokeWidth={1.75}
          aria-hidden
        />
        Repositórios ({count})
      </button>
      {open ? (
        <div className="px-4 pb-4 border-t border-line pt-4">
          <RepositoryLinksPanel
            title=""
            scope={scope}
            displayLinks={displayLinks}
            manageableLinks={manageableLinks}
            canManageLocal={canManageLocal}
            {...(hint ? { hint } : {})}
          />
        </div>
      ) : null}
    </section>
  );
}