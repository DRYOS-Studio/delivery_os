import { TaskStatusCatalogProvider } from "@/components/domain/TaskStatusCatalogContext";
import { getTaskStatusCatalog } from "@/lib/db/queries/task-statuses";

export async function TaskStatusCatalogBoot({
  children,
}: {
  children: React.ReactNode;
}): Promise<React.JSX.Element> {
  let catalog: Awaited<ReturnType<typeof getTaskStatusCatalog>> = [];
  try {
    catalog = await getTaskStatusCatalog();
  } catch {
    /* migration não aplicada em dev */
  }
  return (
    <TaskStatusCatalogProvider catalog={catalog}>{children}</TaskStatusCatalogProvider>
  );
}