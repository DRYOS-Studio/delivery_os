import { getProfile } from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";
import {
  OPERATION_DETAIL_SELECT_ADMIN,
  OPERATION_DETAIL_SELECT_MEMBER,
  OPERATION_LIST_SELECT_ADMIN,
  OPERATION_LIST_SELECT_MEMBER,
} from "@/lib/db/queries/operation-select";
import { normalizeEmbedOne } from "@/lib/db/normalize-embed";
import { ACTIVE_STATUSES } from "@/lib/utils/operation-status";
import type { Database } from "@/lib/db/types";
import { operationCatalogLineLabel } from "@/lib/catalog/operation-catalog-group";
import { withCatalogGroupSelectFallback } from "@/lib/db/queries/operation-catalog-fallback";
import { isOpenStatus, type TaskStatus } from "@/lib/db/queries/tasks";
import { getTaskStatusCatalog } from "@/lib/db/queries/task-statuses";

type Op = Database["public"]["Tables"]["operations"]["Row"];
type Frente = Database["public"]["Tables"]["frentes"]["Row"];

type FrenteForCard = Pick<
  Frente,
  | "id"
  | "name"
  | "cycle_type"
  | "actionable_status"
  | "actionable_status_since"
  | "created_at"
>;

export type OperationCardData = {
  id: string;
  clientName: string;
  operationName: string;
  catalogLineLabel: string;
  status: Op["status"];
  firstFrente: FrenteForCard | null;
  teamSize: number;
};

const ACTIVE_OPERATION_CARD_SELECT_WITH_CATALOG = `
  id,
  name,
  status,
  catalog_group,
  product_line,
  client:clients!inner(name, slug, archived_at),
  frentes(
    id,
    name,
    cycle_type,
    actionable_status,
    actionable_status_since,
    created_at,
    allocations(id)
  )
`;

type ActiveOperationCardRow = {
  id: string;
  name: string;
  status: Op["status"];
  catalog_group?: Op["catalog_group"] | null;
  product_line: Op["product_line"];
  client: { name: string; slug: string; archived_at: string | null } | null;
  frentes:
    | {
        id: string;
        name: string;
        cycle_type: Frente["cycle_type"];
        actionable_status: string;
        actionable_status_since: string;
        created_at: string;
        allocations: { id: string }[] | null;
      }[]
    | null;
};

/**
 * `scope: "ativa"`  → agregados e grids (exclui status terminal).
 * `scope: "visivel"` → listas de detalhe (Cliente, Pessoa): a Operação encerrada
 *   PRECISA continuar aparecendo, senão o usuário não a alcança para arquivar.
 * Os dois excluem Operação de Cliente arquivado.
 */
export async function getActiveOperations(
  options: {
    clientId?: string;
    scope?: "ativa" | "visivel";
    /** Painel de entrega (/): exclui operações `is_delivery = false`. */
    deliveryOnly?: boolean;
  } = {},
): Promise<OperationCardData[]> {
  const supabase = await createServer();

  function buildQuery(select: string) {
    let query = supabase
      .from("operations")
      .select(select)
      .is("archived_at", null)
      .is("client.archived_at", null)
      .order("created_at", { ascending: false });

    if ((options.scope ?? "ativa") === "ativa") {
      query = query.in("status", ACTIVE_STATUSES);
    }

    if (options.clientId) {
      query = query.eq("client_id", options.clientId);
    }

    if (options.deliveryOnly === true) {
      query = query.eq("is_delivery", true);
    }

    return query;
  }

  const { data, error } = await withCatalogGroupSelectFallback(
    ACTIVE_OPERATION_CARD_SELECT_WITH_CATALOG,
    async (select) => await buildQuery(select),
  );

  if (error) {
    throw new Error(`getActiveOperations: ${error.message}`);
  }

  if (!data) return [];

  const rows = data as unknown as ActiveOperationCardRow[];

  return rows.map((op): OperationCardData => {
    const frentes = (op.frentes ?? []).slice().sort((a, b) => {
      const aTime = new Date(a.created_at).getTime();
      const bTime = new Date(b.created_at).getTime();
      return aTime - bTime;
    });

    const firstFrenteRow = frentes[0] ?? null;

    const teamSize = (op.frentes ?? []).reduce(
      (sum, f) => sum + (f.allocations?.length ?? 0),
      0,
    );

    return {
      id: op.id,
      clientName: op.client?.name ?? "—",
      operationName: op.name,
      catalogLineLabel: operationCatalogLineLabel(
        op.catalog_group,
        op.product_line,
      ),
      status: op.status,
      firstFrente: firstFrenteRow
        ? {
            id: firstFrenteRow.id,
            name: firstFrenteRow.name,
            cycle_type: firstFrenteRow.cycle_type,
            actionable_status: firstFrenteRow.actionable_status,
            actionable_status_since: firstFrenteRow.actionable_status_since,
            created_at: firstFrenteRow.created_at,
          }
        : null,
      teamSize,
    };
  });
}

// =============================================================================
// Listagem completa pra tabela /operations
// =============================================================================

type OpRecurrence = Database["public"]["Enums"]["recurrence"];

export type OperationListItem = {
  id: string;
  name: string;
  clientId: string;
  clientName: string;
  clientSlug: string;
  catalogLineLabel: string;
  status: Op["status"];
  recurrence: OpRecurrence | null;
  monthlyRecurringRevenue: number | null;
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
  activeFrentes: number;
  archivedAt: string | null;
};

async function callerIsAdmin(): Promise<boolean> {
  const profile = await getProfile();
  return profile?.role === "admin";
}

/**
 * Predicado VISÍVEL: `archived_at IS NULL` + Cliente dono não arquivado.
 * **Sem filtro de status** — de propósito. Operação `concluida`/`cancelada` continua
 * listada (com a pill do status) porque é por esta lista que se chega nela para
 * arquivar; filtrar por status aqui recriaria o beco sem saída.
 *
 * `includeArchived` serve só a seção "Arquivados" de `/operations`. Os arquivados
 * vêm na mesma query e a página separa em JS (padrão de catalog/products).
 */
export async function listOperations(
  options: { search?: string | undefined; includeArchived?: boolean } = {},
): Promise<OperationListItem[]> {
  const supabase = await createServer();
  const isAdmin = await callerIsAdmin();
  const search = options.search?.trim();
  const includeArchived = options.includeArchived ?? false;

  const listSelect = isAdmin
    ? OPERATION_LIST_SELECT_ADMIN
    : OPERATION_LIST_SELECT_MEMBER;

  const base = (select: string) => {
    const q = supabase.from("operations").select(select);
    return includeArchived ? q : q.is("archived_at", null);
  };

  const listWithSelect = async <T>(
    build: (
      select: string,
    ) => Promise<{ data: T; error: { message: string } | null }>,
  ): Promise<T> => {
    const { data, error } = await withCatalogGroupSelectFallback(
      listSelect,
      build,
    );
    if (error) throw new Error(`listOperations: ${error.message}`);
    return data ?? ([] as T);
  };

  // Sem search: query direta com embed
  if (!search) {
    const data = await listWithSelect(async (select) =>
      await base(select)
        .is("client.archived_at", null)
        .order("created_at", { ascending: false }),
    );
    return (data as unknown as ListRow[]).map(toListItem);
  }

  // Com search: PostgREST não suporta OR cross-table simples;
  // 2 queries paralelas + dedupe.
  const escaped = search.replace(/[%_]/g, (m) => `\\${m}`);
  const [byOpName, byClientName] = await Promise.all([
    listWithSelect(async (select) =>
      await base(select)
        .is("client.archived_at", null)
        .ilike("name", `%${escaped}%`)
        .order("created_at", { ascending: false }),
    ),
    listWithSelect(async (select) =>
      await base(select)
        .is("client.archived_at", null)
        .ilike("client.name", `%${escaped}%`)
        .order("created_at", { ascending: false }),
    ),
  ]);
  const merged = new Map<string, ReturnType<typeof toListItem>>();
  for (const row of byOpName as unknown as ListRow[])
    merged.set(row.id, toListItem(row));
  for (const row of byClientName as unknown as ListRow[])
    if (!merged.has(row.id)) merged.set(row.id, toListItem(row));

  return Array.from(merged.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
}

type ListFinancialEmbed = {
  recurrence: OpRecurrence | null;
  monthly_recurring_revenue: number | null;
};

type ListRow = {
  id: string;
  name: string;
  client_id: string;
  catalog_group?: Op["catalog_group"] | null;
  product_line: Op["product_line"];
  status: Op["status"];
  start_date: string | null;
  end_date: string | null;
  created_at: string;
  archived_at: string | null;
  financial?: ListFinancialEmbed | ListFinancialEmbed[] | null;
  client: { name: string; slug: string } | null;
  frentes: { id: string; archived_at: string | null; phase: string }[] | null;
};

function toListItem(row: ListRow): OperationListItem {
  const activeFrentes = (row.frentes ?? []).filter(
    (f) => f.archived_at === null && f.phase !== "encerrada",
  ).length;
  return {
    id: row.id,
    name: row.name,
    clientId: row.client_id,
    clientName: row.client?.name ?? "—",
    clientSlug: row.client?.slug ?? "—",
    catalogLineLabel: operationCatalogLineLabel(
      row.catalog_group,
      row.product_line,
    ),
    status: row.status,
    recurrence: normalizeEmbedOne(row.financial ?? null)?.recurrence ?? null,
    monthlyRecurringRevenue:
      normalizeEmbedOne(row.financial ?? null)?.monthly_recurring_revenue ??
      null,
    startDate: row.start_date,
    endDate: row.end_date,
    createdAt: row.created_at,
    activeFrentes,
    archivedAt: row.archived_at,
  };
}

// =============================================================================
// Detalhe da Operação
// =============================================================================

export type FrenteListItem = {
  id: string;
  name: string;
  cycleType: Database["public"]["Enums"]["frente_cycle_type"];
  domain: Database["public"]["Enums"]["frente_domain"];
  phase: Database["public"]["Enums"]["frente_phase"];
  actionableStatus: string;
  actionableStatusSince: string;
  responsiblePersonId: string | null;
  responsibleName: string | null;
  openTasksCount: number;
};

export type OperationDetail = {
  id: string;
  name: string;
  isDelivery: boolean;
  catalogGroup: Op["catalog_group"];
  legacyProductLine: Op["product_line"];
  catalogLineLabel: string;
  status: Op["status"];
  recurrence: OpRecurrence | null;
  monthlyRecurringRevenue: number | null;
  monthlyFixedCost: number | null;
  taxRatePct: number | null;
  responseHours: number | null;
  resolutionHours: number | null;
  diagnosticId: string | null;
  startDate: string | null;
  endDate: string | null;
  notificationWebhookUrl: string | null;
  createdAt: string;
  client: {
    id: string;
    name: string;
    slug: string;
  };
  frentes: FrenteListItem[];
};

/**
 * VISÍVEL. `includeArchived` existe para o restore: sem ele a action leria a Operação
 * arquivada e receberia `not_found` em 100% dos casos.
 */
export async function getOperation(
  id: string,
  options: { includeArchived?: boolean } = {},
): Promise<OperationDetail | null> {
  const isAdmin = await callerIsAdmin();
  const supabase = await createServer();
  const detailSelect = isAdmin
    ? OPERATION_DETAIL_SELECT_ADMIN
    : OPERATION_DETAIL_SELECT_MEMBER;
  const { data, error } = await withCatalogGroupSelectFallback(
    detailSelect,
    async (select) => {
      const q = supabase
        .from("operations")
        .select(select)
        .eq("id", id)
        .is("client.archived_at", null);
      return await (options.includeArchived ? q : q.is("archived_at", null)).maybeSingle();
    },
  );
  if (error) throw new Error(`getOperation: ${error.message}`);
  if (!data) return null;

  const taskStatusCatalog = await getTaskStatusCatalog();

  type ClientEmbed = {
    id: string;
    name: string;
    slug: string;
    archived_at: string | null;
  };

  type FinancialEmbed = {
    recurrence: OpRecurrence | null;
    monthly_recurring_revenue: number | null;
    monthly_fixed_cost: number | null;
    tax_rate_pct: number | null;
    notification_webhook_url: string | null;
  };

  type DetailBase = {
    id: string;
    name: string;
    is_delivery?: boolean | null;
    catalog_group?: Op["catalog_group"] | null;
    product_line: Op["product_line"];
    status: Op["status"];
    response_hours: number | null;
    resolution_hours: number | null;
    diagnostic_id: string | null;
    start_date: string | null;
    end_date: string | null;
    created_at: string;
    client: ClientEmbed | ClientEmbed[] | null;
    financial?: FinancialEmbed | FinancialEmbed[] | null;
    frentes: Array<{
      id: string;
      name: string;
      cycle_type: Frente["cycle_type"];
      domain: Frente["domain"];
      phase: Frente["phase"];
      actionable_status: string;
      actionable_status_since: string;
      responsible_person_id: string | null;
      archived_at: string | null;
      created_at: string;
      responsible: { name: string } | { name: string }[] | null;
      tasks?: Array<{ status: TaskStatus; parent_task_id: string | null }>;
    }> | null;
  };

  const row = data as unknown as DetailBase;

  const clientEmbed = normalizeEmbedOne(row.client);
  if (!clientEmbed) return null;

  const frentes: FrenteListItem[] = (row.frentes ?? [])
    .filter((f) => f.archived_at === null)
    .sort((a, b) =>
      (a.created_at ?? "").localeCompare(b.created_at ?? "", undefined, {
        numeric: true,
      }),
    )
    .map((f) => {
      const tasksList =
        (
          f as unknown as {
            tasks?: Array<{
              status: TaskStatus;
              parent_task_id: string | null;
            }>;
          }
        ).tasks ?? [];
      // Subtarefa não conta: mesma regra do header do detalhe da Frente
      // (app/operations/[id]/frentes/[fid]/page.tsx). Contar as duas coisas
      // fazia a mesma Frente mostrar números diferentes nas duas telas.
      const openTasksCount = tasksList.filter(
        (t) => t.parent_task_id === null && isOpenStatus(t.status, taskStatusCatalog),
      ).length;
      return {
        id: f.id,
        name: f.name,
        cycleType: f.cycle_type,
        domain: f.domain,
        phase: f.phase,
        actionableStatus: f.actionable_status,
        actionableStatusSince: f.actionable_status_since,
        responsiblePersonId: f.responsible_person_id,
        responsibleName:
          normalizeEmbedOne(
            f.responsible as { name: string } | { name: string }[] | null,
          )?.name ?? null,
        openTasksCount,
      };
    });

  const fin = isAdmin ? normalizeEmbedOne(row.financial ?? null) : null;
  return {
    id: row.id,
    name: row.name,
    isDelivery: row.is_delivery !== false,
    catalogGroup: row.catalog_group ?? null,
    legacyProductLine: row.product_line,
    catalogLineLabel: operationCatalogLineLabel(
      row.catalog_group,
      row.product_line,
    ),
    status: row.status,
    recurrence: fin?.recurrence ?? null,
    monthlyRecurringRevenue: fin?.monthly_recurring_revenue ?? null,
    monthlyFixedCost: fin?.monthly_fixed_cost ?? null,
    taxRatePct: fin?.tax_rate_pct ?? null,
    responseHours: row.response_hours,
    resolutionHours: row.resolution_hours,
    diagnosticId: row.diagnostic_id,
    startDate: row.start_date,
    endDate: row.end_date,
    notificationWebhookUrl: fin?.notification_webhook_url ?? null,
    createdAt: row.created_at,
    client: {
      id: clientEmbed.id,
      name: clientEmbed.name,
      slug: clientEmbed.slug,
    },
    frentes,
  };
}

export async function countActiveOperations(): Promise<number> {
  const supabase = await createServer();
  const { count, error } = await supabase
    .from("operations")
    .select("id, client:clients!inner(archived_at)", {
      count: "exact",
      head: true,
    })
    .is("archived_at", null)
    .is("client.archived_at", null)
    .in("status", ACTIVE_STATUSES);
  if (error) throw new Error(`countActiveOperations: ${error.message}`);
  return count ?? 0;
}

export type OperationWithFrentes = {
  id: string;
  name: string;
  clientId: string | null;
  clientName: string;
  frentes: { id: string; name: string }[];
};

/**
 * Operações visíveis (RLS) não-arquivadas, cada uma com suas Frentes ativas.
 * Alimenta pickers em cascata (Operação → Frente) sem round-trips por seleção.
 * Operações sem Frente ativa são omitidas — não há onde criar a tarefa.
 */
export async function listOperationsWithFrentes(): Promise<
  OperationWithFrentes[]
> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("operations")
    .select(
      `
      id, name,
      client:clients!fk_operations_client_id!inner (id, name, archived_at),
      frentes (id, name, archived_at)
      `,
    )
    .is("archived_at", null)
    .is("client.archived_at", null)
    .in("status", ACTIVE_STATUSES)
    .order("name", { ascending: true });
  if (error) throw new Error(`listOperationsWithFrentes: ${error.message}`);
  if (!data) return [];

  type Row = {
    id: string;
    name: string;
    client: { id: string; name: string } | { id: string; name: string }[] | null;
    frentes:
      | { id: string; name: string; archived_at: string | null }[]
      | null;
  };

  return (data as unknown as Row[])
    .map((op): OperationWithFrentes => {
      const client = Array.isArray(op.client) ? op.client[0] : op.client;
      const frentes = (op.frentes ?? [])
        .filter((f) => f.archived_at === null)
        .map((f) => ({ id: f.id, name: f.name }))
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
      return {
        id: op.id,
        name: op.name,
        clientId: client?.id ?? null,
        clientName: client?.name ?? "—",
        frentes,
      };
    })
    .filter((op) => op.frentes.length > 0);
}

export async function getClientOperationsMrrSum(clientId: string): Promise<number> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("operation_financials")
    .select(
      "monthly_recurring_revenue, operation:operations!inner(client_id, archived_at, status)",
    )
    .eq("operation.client_id", clientId)
    .is("operation.archived_at", null)
    .in("operation.status", ACTIVE_STATUSES);
  if (error) throw new Error(`getClientOperationsMrrSum: ${error.message}`);
  return (data ?? []).reduce((s, row) => {
    const v = row.monthly_recurring_revenue;
    return s + (v === null || v === undefined ? 0 : Number(v));
  }, 0);
}

