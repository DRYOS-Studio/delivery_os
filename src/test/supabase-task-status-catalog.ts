import { defaultTaskStatusCatalog } from "@/lib/tasks/task-status-catalog";

/** Chain mínimo do Supabase mock para `task_status_catalog` (MCP + actions). */
export function supabaseTaskStatusCatalogChain(): {
  select: () => {
    eq: (column: string, key: string) => {
      maybeSingle: () => Promise<{ data: { key: string; is_active: boolean } | null; error: null }>;
    };
    order: () => Promise<{ data: unknown[]; error: null }>;
  };
} {
  const rows = defaultTaskStatusCatalog().map((c) => ({
    key: c.key,
    label: c.label,
    pill_variant: c.pillVariant,
    sort_order: c.sortOrder,
    semantic_category: c.semanticCategory,
    is_system: c.isSystem,
    is_active: c.isActive,
    archived_at: c.archivedAt,
  }));

  return {
    select: () => ({
      eq: (_column: string, key: string) => ({
        maybeSingle: async () => ({
          data: { key, is_active: rows.some((r) => r.key === key && r.is_active) },
          error: null,
        }),
      }),
      order: async () => ({ data: rows, error: null }),
    }),
  };
}