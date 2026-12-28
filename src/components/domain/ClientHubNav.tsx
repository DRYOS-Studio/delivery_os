"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import {
  CLIENT_HUB_TABS,
  type ClientHubTabKey,
} from "@/lib/utils/client-hub-tabs";
import { cn } from "@/lib/utils/cn";

const HIDDEN_NAV_TAB_KEYS = new Set<ClientHubTabKey>(["cac", "diagnostico"]);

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

function activeTabFromPathname(
  clientId: string,
  pathname: string,
): ClientHubTabKey {
  const base = `/clients/${clientId}`;
  if (pathname === base || pathname === `${base}/`) return "visao";
  for (const t of CLIENT_HUB_TABS) {
    if (t.key === "visao") continue;
    const href = t.href(clientId);
    if (pathname === href || pathname.startsWith(`${href}/`)) return t.key;
  }
  return "visao";
}

type Props = {
  clientId: string;
  isAdmin: boolean;
  canAccessVault?: boolean;
};

export function ClientHubNav({
  clientId,
  isAdmin,
  canAccessVault = false,
}: Props): React.JSX.Element {
  const pathname = usePathname();
  const active = activeTabFromPathname(clientId, pathname);
  const tabs = CLIENT_HUB_TABS.filter((t) => {
    if (HIDDEN_NAV_TAB_KEYS.has(t.key)) return false;
    if (t.adminOnly && !isAdmin) return false;
    if (t.requiresVaultAccess && !isAdmin && !canAccessVault) return false;
    return true;
  });

  return (
    <nav className="sticky top-0 z-10 bg-bg border-b border-line mb-7 -mx-4 px-4 md:-mx-7 md:px-7">
      <div className="flex gap-1 overflow-x-auto -mb-px scrollbar-thin snap-x snap-mandatory md:snap-none">
        {tabs.map((t) => {
          const isActive = t.key === active;
          return (
            <Link
              key={t.key}
              href={t.href(clientId)}
              prefetch={false}
              className={cn(
                "relative snap-start shrink-0 px-3 py-2.5 text-sm font-medium border-b-2 transition-colors",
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
      </div>
    </nav>
  );
}