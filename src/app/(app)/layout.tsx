import { TaskStatusCatalogProvider } from "@/components/domain/TaskStatusCatalogContext";
import { MobileShell } from "@/components/layout/MobileShell";
import { Sidebar } from "@/components/layout/Sidebar";
import { getTaskStatusCatalog } from "@/lib/db/queries/task-statuses";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let catalog: Awaited<ReturnType<typeof getTaskStatusCatalog>> = [];
  try {
    catalog = await getTaskStatusCatalog();
  } catch {
    /* migration não aplicada em dev */
  }

  return (
    <TaskStatusCatalogProvider catalog={catalog}>
      <MobileShell sidebar={<Sidebar />}>{children}</MobileShell>
    </TaskStatusCatalogProvider>
  );
}
