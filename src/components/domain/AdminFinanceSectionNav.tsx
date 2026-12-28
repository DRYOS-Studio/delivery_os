"use client";

import Link, { useLinkStatus } from "next/link";
import { cn } from "@/lib/utils/cn";
import {
  ADMIN_FINANCE_MAIN_TABS,
  adminFinanceMainTabHref,
  type AdminFinanceSection,
} from "@/lib/utils/admin-finance-navigation";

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
  activeSection: AdminFinanceSection;
};

export function AdminFinanceSectionNav({
  activeSection,
}: Props): React.JSX.Element {
  return (
    <nav
      className="sticky top-0 z-10 bg-bg border-b border-line mb-7 -mx-4 px-4 md:-mx-7 md:px-7"
      data-testid="finance-section-nav"
    >
      <div className="flex gap-1 overflow-x-auto -mb-px scrollbar-thin snap-x snap-mandatory md:snap-none">
        {ADMIN_FINANCE_MAIN_TABS.map((t) => {
          const isActive = t.key === activeSection;
          const href = adminFinanceMainTabHref(t.key);
          return (
            <Link
              key={t.key}
              href={href}
              prefetch={false}
              scroll={false}
              className={cn(
                "relative inline-flex items-center gap-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors snap-start",
                isActive
                  ? "border-ink text-ink"
                  : "border-transparent text-mute hover:text-ink",
              )}
            >
              <span>{t.label}</span>
              <TabPendingIndicator />
            </Link>
          );
        })}
      </div>
    </nav>
  );
}