import { AppNavigationProvider } from "@/components/layout/AppNavigationProvider";
import { CommandPaletteProvider } from "@/components/command/CommandPalette";
import { TaskStatusCatalogProvider } from "@/components/domain/TaskStatusCatalogContext";
import { getProfile } from "@/lib/auth/server";
import { getTaskStatusCatalog } from "@/lib/db/queries/task-statuses";

export async function AppChromeBoot({
  children,
}: {
  children: (isAdmin: boolean) => React.ReactNode;
}): Promise<React.JSX.Element> {
  const [catalog, profile] = await Promise.all([
    getTaskStatusCatalog().catch(() => [] as Awaited<
      ReturnType<typeof getTaskStatusCatalog>
    >),
    getProfile(),
  ]);

  const enabled = Boolean(profile && profile.role !== "partner");
  const isAdmin = profile?.role === "admin";

  return (
    <TaskStatusCatalogProvider catalog={catalog}>
      <CommandPaletteProvider enabled={enabled} isAdmin={isAdmin}>
        <AppNavigationProvider isAdmin={isAdmin}>
          {children(isAdmin)}
        </AppNavigationProvider>
      </CommandPaletteProvider>
    </TaskStatusCatalogProvider>
  );
}