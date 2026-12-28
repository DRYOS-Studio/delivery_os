import { Suspense } from "react";
import { CommandPaletteBoot } from "@/components/layout/CommandPaletteBoot";
import { MobileShell } from "@/components/layout/MobileShell";
import { Sidebar } from "@/components/layout/Sidebar";
import { SidebarFallback } from "@/components/layout/SidebarFallback";
import { TaskStatusCatalogBoot } from "@/components/layout/TaskStatusCatalogBoot";
import { TaskStatusCatalogProvider } from "@/components/domain/TaskStatusCatalogContext";
import { CommandPaletteProvider } from "@/components/command/CommandPalette";

function AppChromeFallback({ children }: { children: React.ReactNode }) {
  return (
    <TaskStatusCatalogProvider catalog={[]}>
      <CommandPaletteProvider enabled={false} isAdmin={false}>
        <MobileShell sidebar={<SidebarFallback />}>{children}</MobileShell>
      </CommandPaletteProvider>
    </TaskStatusCatalogProvider>
  );
}

async function AppChrome({ children }: { children: React.ReactNode }) {
  return (
    <TaskStatusCatalogBoot>
      <CommandPaletteBoot>
        <MobileShell
          sidebar={
            <Suspense fallback={<SidebarFallback />}>
              <Sidebar />
            </Suspense>
          }
        >
          {children}
        </MobileShell>
      </CommandPaletteBoot>
    </TaskStatusCatalogBoot>
  );
}

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<AppChromeFallback>{children}</AppChromeFallback>}>
      <AppChrome>{children}</AppChrome>
    </Suspense>
  );
}