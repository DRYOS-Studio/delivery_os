import { Suspense } from "react";
import { CommandPaletteProvider } from "@/components/command/CommandPalette";
import { TaskStatusCatalogProvider } from "@/components/domain/TaskStatusCatalogContext";
import { AppChromeBoot } from "@/components/layout/AppChromeBoot";
import { AppNavigationProvider } from "@/components/layout/AppNavigationProvider";
import { MobileShell } from "@/components/layout/MobileShell";
import { SectionNavigationSkeleton } from "@/components/layout/SectionNavigationSkeleton";
import { Sidebar } from "@/components/layout/Sidebar";
import { SidebarFallback } from "@/components/layout/SidebarFallback";

function AppChromeFallback() {
  return (
    <TaskStatusCatalogProvider catalog={[]}>
      <CommandPaletteProvider enabled={false} isAdmin={false}>
        <AppNavigationProvider isAdmin={false}>
          <MobileShell sidebar={<SidebarFallback />}>
            <SectionNavigationSkeleton title="Carregando" />
          </MobileShell>
        </AppNavigationProvider>
      </CommandPaletteProvider>
    </TaskStatusCatalogProvider>
  );
}

async function AppChrome({ children }: { children: React.ReactNode }) {
  return (
    <AppChromeBoot>
      {(isAdmin) => (
        <MobileShell
          isAdmin={isAdmin}
          sidebar={
            <Suspense fallback={<SidebarFallback />}>
              <Sidebar />
            </Suspense>
          }
        >
          {children}
        </MobileShell>
      )}
    </AppChromeBoot>
  );
}

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<AppChromeFallback />}>
      <AppChrome>{children}</AppChrome>
    </Suspense>
  );
}