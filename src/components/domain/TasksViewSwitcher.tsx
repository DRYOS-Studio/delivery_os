"use client";

import { Columns3, List } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils/cn";
import {
  TASKS_VIEW_COOKIE,
  tasksViewHref,
  type TasksView,
} from "@/lib/tasks/tasks-view";

function ViewPendingDot() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      aria-hidden
      className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-oak animate-pulse"
    />
  );
}

const OPTIONS: Array<{
  view: TasksView;
  label: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
}> = [
  { view: "lista", label: "Lista", icon: List },
  { view: "kanban", label: "Kanban", icon: Columns3 },
];

/** Lembra a escolha para quando a URL vier sem `?view=` (lido no servidor). */
function rememberView(view: TasksView) {
  document.cookie = `${TASKS_VIEW_COOKIE}=${view}; path=/tasks; max-age=31536000; samesite=lax`;
}

export function TasksViewSwitcher({
  current,
}: {
  current: TasksView;
}): React.JSX.Element {
  const searchParams = useSearchParams();
  const query = searchParams.toString();

  return (
    <nav
      aria-label="Modo de visualização"
      className="inline-flex items-center gap-0.5 bg-surface rounded-pill p-0.5 mb-4"
    >
      {OPTIONS.map(({ view, label, icon: Icon }) => {
        const active = view === current;
        return (
          <Link
            key={view}
            href={tasksViewHref(query, view)}
            prefetch={false}
            scroll={false}
            onClick={() => rememberView(view)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-pill font-mono text-[11px] uppercase tracking-wide transition-colors",
              active ? "bg-card text-ink shadow-sm" : "text-mute hover:text-ink",
            )}
          >
            <Icon className="w-3.5 h-3.5" strokeWidth={1.75} />
            {label}
            <ViewPendingDot />
          </Link>
        );
      })}
    </nav>
  );
}
