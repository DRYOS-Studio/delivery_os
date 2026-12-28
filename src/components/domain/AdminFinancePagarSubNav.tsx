"use client";

import Link, { useLinkStatus } from "next/link";
import { cn } from "@/lib/utils/cn";
import {
  ADMIN_FINANCE_PAGAR_SUBTABS,
  adminFinancePagarViewHref,
  type AdminFinancePagarView,
} from "@/lib/utils/admin-finance-navigation";

function PendingDot() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      aria-hidden
      className="absolute top-1 right-0.5 w-1.5 h-1.5 rounded-full bg-oak animate-pulse"
    />
  );
}

type Props = {
  activeView: AdminFinancePagarView;
  competenceYm?: string;
};

export function AdminFinancePagarSubNav({
  activeView,
  competenceYm,
}: Props): React.JSX.Element {
  return (
    <nav
      className="flex flex-wrap gap-2 mb-6"
      data-testid="finance-pagar-subnav"
      aria-label="Sub-visões de Pagar"
    >
      {ADMIN_FINANCE_PAGAR_SUBTABS.map((t) => {
        const isActive = t.key === activeView;
        const href = adminFinancePagarViewHref(t.key, competenceYm);
        return (
          <Link
            key={t.key}
            href={href}
            prefetch={false}
            scroll={false}
            className={cn(
              "relative text-sm px-3 py-1.5 rounded border transition-colors",
              isActive
                ? "border-ink bg-cream-paper text-ink font-medium"
                : "border-line text-mute hover:text-ink hover:border-mute",
            )}
          >
            {t.label}
            <PendingDot />
          </Link>
        );
      })}
    </nav>
  );
}