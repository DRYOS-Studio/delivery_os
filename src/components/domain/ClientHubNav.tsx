"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { HubMoreMenu } from "@/components/ui/HubMoreMenu";
import type { ClientHubPresence } from "@/lib/db/queries/client-hub-presence";
import {
  buildClientHubMoreMenu,
  clientHubActiveTabFromPathname,
  clientHubMoreButtonActive,
  clientHubMoreMenuActive,
  clientHubPrimaryTabs,
} from "@/lib/utils/client-hub-nav";
import { cn } from "@/lib/utils/cn";

function HubTabPendingIndicator() {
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
  clientId: string;
  isAdmin: boolean;
  canAccessVault?: boolean;
  presence: ClientHubPresence;
};

export function ClientHubNav({
  clientId,
  isAdmin,
  canAccessVault = false,
  presence,
}: Props): React.JSX.Element {
  const pathname = usePathname();
  const active = clientHubActiveTabFromPathname(clientId, pathname);
  const primaryTabs = clientHubPrimaryTabs(isAdmin);
  const moreGroups = buildClientHubMoreMenu({
    clientId,
    isAdmin,
    canAccessVault,
    activeMoreKey: clientHubMoreMenuActive(active),
    presence,
  });
  const moreActive = clientHubMoreButtonActive(active);

  return (
    <nav className="sticky top-0 z-10 bg-bg border-b border-line mb-7 -mx-4 px-4 md:-mx-7 md:px-7">
      <div className="flex gap-1 overflow-x-auto -mb-px scrollbar-thin snap-x snap-mandatory md:snap-none">
        {primaryTabs.map((t) => {
          const isActive = t.key === active;
          return (
            <Link
              key={t.key}
              href={t.href(clientId)}
              prefetch={false}
              className={cn(
                "relative snap-start shrink-0 px-3 py-2.5 text-sm font-medium border-b-2 transition-colors min-h-11 inline-flex items-center",
                isActive
                  ? "border-oak text-ink"
                  : "border-transparent text-mute hover:text-ink",
              )}
            >
              {t.label}
              <HubTabPendingIndicator />
            </Link>
          );
        })}
        <HubMoreMenu groups={moreGroups} isActive={moreActive} />
      </div>
    </nav>
  );
}