import { createServer } from "@/lib/db/client";
import { getTaskStatusCatalog } from "@/lib/db/queries/task-statuses";
import {
  defaultTaskStatusCatalog,
  openStatusKeys,
} from "@/lib/tasks/task-status-catalog";
import { escapePostgrestIlike } from "@/lib/utils/postgrest-filter-escape";

const GROUP_LIMIT = 5;

export type CommandSearchHit = {
  id: string;
  label: string;
  href: string;
  meta?: string;
};

export type CommandSearchGroups = {
  clients: CommandSearchHit[];
  operations: CommandSearchHit[];
  tasks: CommandSearchHit[];
};

export async function searchCommandPaletteEntities(
  term: string,
): Promise<CommandSearchGroups> {
  const trimmed = term.trim();
  if (trimmed.length < 2) {
    return { clients: [], operations: [], tasks: [] };
  }

  const escaped = escapePostgrestIlike(trimmed);
  const supabase = await createServer();
  const catalog = await getTaskStatusCatalog();
  const open = openStatusKeys(
    catalog.length > 0 ? catalog : defaultTaskStatusCatalog(),
  );

  const [clientsRes, operationsRes, tasksRes] = await Promise.all([
    supabase
      .from("clients")
      .select("id, name, slug")
      .is("archived_at", null)
      .or(`name.ilike.%${escaped}%,slug.ilike.%${escaped}%`)
      .order("name", { ascending: true })
      .limit(GROUP_LIMIT),
    supabase
      .from("operations")
      .select("id, name, client:clients!fk_operations_client_id(name, archived_at)")
      .is("archived_at", null)
      .ilike("name", `%${escaped}%`)
      .order("created_at", { ascending: false })
      .limit(GROUP_LIMIT),
    supabase
      .from("tasks")
      .select(
        "id, title, operation:operations!fk_tasks_operation_id!inner(name, archived_at)",
      )
      .is("operation.archived_at", null)
      .in("status", open)
      .ilike("title", `%${escaped}%`)
      .order("updated_at", { ascending: false })
      .limit(GROUP_LIMIT),
  ]);

  if (clientsRes.error) {
    throw new Error(`searchCommandPaletteEntities clients: ${clientsRes.error.message}`);
  }
  if (operationsRes.error) {
    throw new Error(
      `searchCommandPaletteEntities operations: ${operationsRes.error.message}`,
    );
  }
  if (tasksRes.error) {
    throw new Error(`searchCommandPaletteEntities tasks: ${tasksRes.error.message}`);
  }

  const clients: CommandSearchHit[] = (clientsRes.data ?? []).map((c) => ({
    id: c.id,
    label: c.name,
    href: `/clients/${c.id}`,
    meta: c.slug,
  }));

  const operations: CommandSearchHit[] = (operationsRes.data ?? [])
    .filter((o) => {
      const client = o.client as { archived_at: string | null } | null;
      return client?.archived_at == null;
    })
    .map((o) => {
      const client = o.client as { name: string } | null;
      const hit: CommandSearchHit = {
        id: o.id,
        label: o.name,
        href: `/operations/${o.id}`,
      };
      if (client?.name) hit.meta = client.name;
      return hit;
    })
    .slice(0, GROUP_LIMIT);

  const tasks: CommandSearchHit[] = (tasksRes.data ?? []).map((t) => {
    const op = t.operation as { name: string } | null;
    const hit: CommandSearchHit = {
      id: t.id,
      label: t.title,
      href: `/tasks/${t.id}`,
    };
    if (op?.name) hit.meta = op.name;
    return hit;
  });

  return { clients, operations, tasks };
}

export { GROUP_LIMIT as COMMAND_SEARCH_GROUP_LIMIT };