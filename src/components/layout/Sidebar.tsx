import { LogOut } from "lucide-react";
import { signOutAction } from "@/lib/actions/auth";
import { getProfile } from "@/lib/auth/server";
import { SidebarNav } from "@/components/layout/SidebarNav";
import { FinancialPrivacyToggle } from "@/components/financial-privacy/FinancialPrivacyToggle";
import { SidebarSearchTrigger } from "@/components/layout/SidebarSearchTrigger";
import { Avatar } from "@/components/ui/Avatar";
import { Pill } from "@/components/ui/Pill";
import { countActiveClients } from "@/lib/db/queries/clients";
import { countHotCriticalFrentes } from "@/lib/db/queries/frentes";
import { countActiveOperations } from "@/lib/db/queries/operations";
import { countActivePersons } from "@/lib/db/queries/persons";
import { countMyOpenTasks } from "@/lib/db/queries/tasks";
import { initialsFromEmail } from "@/lib/utils/initials";

export async function Sidebar() {
  const [
    profile,
    clientsCount,
    operationsCount,
    personsCounts,
    hotCriticalCount,
    myOpenTasks,
  ] = await Promise.all([
    getProfile(),
    countActiveClients(),
    countActiveOperations(),
    countActivePersons(),
    countHotCriticalFrentes(),
    (async () => {
      const p = await getProfile();
      if (!p?.personId) return 0;
      return countMyOpenTasks(p.personId);
    })(),
  ]);
  const email = profile?.user.email ?? "anon";
  const isAdmin = profile?.role === "admin";
  const myTasksCount = myOpenTasks > 0 ? myOpenTasks : undefined;

  return (
    <aside className="h-full w-full bg-surface border-r border-line p-5 flex flex-col overflow-y-auto">
      <div className="flex items-center gap-2 mb-7">
        <div className="w-8 h-8 rounded-sm bg-ink text-bg flex items-center justify-center font-display font-semibold text-sm shrink-0">
          D
        </div>
        <div className="flex flex-col leading-tight min-w-0">
          <span className="font-display text-base text-ink font-semibold">
            DRYOS
          </span>
          <span className="font-mono text-[10px] text-mute uppercase tracking-wide">
            Studio
          </span>
        </div>
        {isAdmin ? (
          <div className="ml-auto shrink-0">
            <FinancialPrivacyToggle />
          </div>
        ) : null}
      </div>

      <SidebarSearchTrigger />

      <SidebarNav
        clientsCount={clientsCount}
        operationsCount={operationsCount}
        personsCount={personsCounts.total}
        hotCriticalCount={hotCriticalCount}
        myTasksCount={myTasksCount}
        isAdmin={isAdmin}
      />

      <div className="flex-1" />

      <div className="border-t border-line pt-3 mt-3 space-y-2">
        <div className="flex items-center gap-2">
          <Avatar size="sm" initials={initialsFromEmail(email)} color="oak" />
          <span
            className="font-mono text-xs text-mute truncate flex-1"
            title={email}
          >
            {email}
          </span>
          <form action={signOutAction}>
            <button
              type="submit"
              className="text-mute hover:text-ink transition-colors"
              aria-label="Sair"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </form>
        </div>
        {profile && (
          <Pill variant={isAdmin ? "sage" : "neutral"}>
            {isAdmin ? "Admin" : "Member"}
          </Pill>
        )}
      </div>
    </aside>
  );
}
