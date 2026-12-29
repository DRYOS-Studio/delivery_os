"use client";

import Link, { useLinkStatus } from "next/link";
import { Pill } from "@/components/ui/Pill";
import { HubMoreMenu } from "@/components/ui/HubMoreMenu";
import type { OperationHubPresence } from "@/lib/db/queries/operation-hub-presence";
import {
  buildOperationHubMoreMenu,
  buildOperationPrimaryTabs,
  operationHubMoreButtonActive,
  type OperationTabKey,
} from "@/lib/utils/operation-hub-nav";
import { cn } from "@/lib/utils/cn";

function TabPendingIndicator() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      aria-hidden
      className="absolute top-1.5 right-0.5 w-1.5 h-1.5 rounded-full bg-oak animate-pulse"
    />
  );
}

type Props = {
  operationId: string;
  activeTab: OperationTabKey;
  isAdmin: boolean;
  showAreaTab: boolean;
  showCosts: boolean;
  canAccessVault: boolean;
  frentesCount: number;
  eventosCount: number;
  costsCount?: number;
  credentialsCount?: number;
  presence: OperationHubPresence;
  attachmentsCount: number;
  openIncidentsCount: number;
  areaTasksCount: number;
  briefingHas: boolean;
  briefingMeta?: string;
};

export function OperationHubNav({
  operationId,
  activeTab,
  isAdmin,
  showAreaTab,
  showCosts,
  canAccessVault,
  frentesCount,
  eventosCount,
  costsCount,
  credentialsCount,
  presence,
  attachmentsCount,
  openIncidentsCount,
  areaTasksCount,
  briefingHas,
  briefingMeta,
}: Props): React.JSX.Element {
  const basePath = `/operations/${operationId}`;
  const primaryTabs = buildOperationPrimaryTabs({
    isAdmin,
    showCosts,
    canAccessVault,
    frentesCount,
    eventosCount,
    ...(costsCount !== undefined ? { costsCount } : {}),
    ...(credentialsCount !== undefined ? { credentialsCount } : {}),
  });
  const moreGroups = buildOperationHubMoreMenu({
    operationId,
    isAdmin,
    showAreaTab,
    activeTab,
    presence,
    attachmentsCount,
    openIncidentsCount,
    areaTasksCount,
    briefingHas,
    ...(briefingMeta !== undefined ? { briefingMeta } : {}),
  });
  const moreActive = operationHubMoreButtonActive(activeTab);

  return (
    <nav className="sticky top-0 z-10 bg-bg border-b border-line mb-7 -mx-4 px-4 md:-mx-7 md:px-7">
      <div className="flex gap-1 overflow-x-auto -mb-px scrollbar-thin snap-x snap-mandatory md:snap-none">
        {primaryTabs.map((t) => {
          const isActive = t.key === activeTab;
          const href = `${basePath}?tab=${t.key}`;
          const display =
            t.count !== undefined && t.count > 99 ? "99+" : t.count;
          return (
            <Link
              key={t.key}
              href={href}
              prefetch={false}
              scroll={false}
              className={cn(
                "relative inline-flex items-center gap-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors snap-start min-h-11",
                isActive
                  ? "border-ink text-ink"
                  : "border-transparent text-mute hover:text-ink",
              )}
            >
              <span>{t.label}</span>
              {display !== undefined ? (
                <Pill variant={isActive ? "oak" : "neutral"}>{display}</Pill>
              ) : null}
              <TabPendingIndicator />
            </Link>
          );
        })}
        <HubMoreMenu groups={moreGroups} isActive={moreActive} />
      </div>
    </nav>
  );
}