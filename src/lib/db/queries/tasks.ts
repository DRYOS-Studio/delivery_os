import { cache } from "react";
import { createServer } from "@/lib/db/client";
import type { Database } from "@/lib/db/types";
import { TASKS_PAGE_LIMIT } from "@/lib/tasks/tasks-page-limit";
import { getTaskStatusCatalog } from "@/lib/db/queries/task-statuses";
import type { TaskListScope } from "@/lib/tasks/task-list-scope";
import {
  applyTaskListDeliveryOnly,
  type TaskListQueryOptions,
} from "@/lib/tasks/task-list-query-options";

export type { TaskListQueryOptions };
import {
  buildParentAssigneeCountMap,
  rowMatchesPendencyFilters,
  type TaskPendencyFilter,
} from "@/lib/tasks/task-pendency";
import {
  doneStatusKeys,
  isDoneStatus,
  isOpenStatus as isOpenStatusWithCatalog,
  openStatusKeys,
  type TaskStatus,
} from "@/lib/tasks/task-status-catalog";

export type { TaskStatus };

async function statusKeysForQueries(): Promise<{
  open: string[];
  done: string[];
  catalog: Awaited<ReturnType<typeof getTaskStatusCatalog>>;
}> {
  const catalog = await getTaskStatusCatalog();
  return {
    catalog,
    open: openStatusKeys(catalog),
    done: doneStatusKeys(catalog),
  };
}

export function isOpenStatus(
  status: TaskStatus,
  catalog: Awaited<ReturnType<typeof getTaskStatusCatalog>>,
): boolean {
  return isOpenStatusWithCatalog(status, catalog);
}

export type TaskAssignee = {
  id: string;
  name: string;
  kind: Database["public"]["Enums"]["person_kind"];
};
/** Área da tarefa (FK areas) embedada pra exibição. null = tarefa de entrega. */
export type TaskAreaRef = { id: string; name: string };

export type TaskKind = Database["public"]["Tables"]["tasks"]["Row"]["task_kind"];
export type TaskDesignFields = {
  briefing: string;
  copy: string;
  format: string;
  dimensions: string;
  quantity: number;
  reviewerId: string;
  approvedVersionId: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
};

export type TaskRow = {
  id: string;
  taskKind: TaskKind;
  design: TaskDesignFields | null;
  frenteId: string | null;
  operationId: string;
  areaId: string | null;
  area: TaskAreaRef | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  assignees: TaskAssignee[];
  parentTaskId: string | null;
  startDate: string | null;
  dueDate: string | null;
  tags: string[] | null;
  quickWinId: string | null;
  slaIncidentId: string | null;
  sourceMeetingId: string | null;
  sourceMeetingTitle: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};

type AssigneeJoin = { person: TaskAssignee | TaskAssignee[] | null };

type DesignColumns = {
  task_kind: TaskKind;
  design_briefing: string | null;
  design_copy: string | null;
  design_format: string | null;
  design_dimensions: string | null;
  design_quantity: number | null;
  design_reviewer_id: string | null;
  design_approved_version_id: string | null;
  design_approved_by: string | null;
  design_approved_at: string | null;
};

/** Design só com o contrato completo (o CHECK do banco garante); senão trata como dado ausente. */
export function mapDesignFields(row: DesignColumns): TaskDesignFields | null {
  if (row.task_kind !== "design") return null;
  if (!row.design_briefing || !row.design_copy || !row.design_format || !row.design_dimensions
    || row.design_quantity == null || !row.design_reviewer_id) return null;
  return {
    briefing: row.design_briefing,
    copy: row.design_copy,
    format: row.design_format,
    dimensions: row.design_dimensions,
    quantity: row.design_quantity,
    reviewerId: row.design_reviewer_id,
    approvedVersionId: row.design_approved_version_id,
    approvedBy: row.design_approved_by,
    approvedAt: row.design_approved_at,
  };
}

const DESIGN_SELECT = `task_kind, design_briefing, design_copy, design_format, design_dimensions,
  design_quantity, design_reviewer_id, design_approved_version_id, design_approved_by, design_approved_at`;

type TaskJoinedRow = DesignColumns & {
  id: string;
  frente_id: string | null;
  operation_id: string;
  area_id: string | null;
  area: TaskAreaRef | TaskAreaRef[] | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  parent_task_id: string | null;
  start_date: string | null;
  due_date: string | null;
  tags: string[] | null;
  quick_win_id: string | null;
  sla_incident_id: string | null;
  source_meeting_id: string | null;
  source_meeting: { id: string; title: string } | { id: string; title: string }[] | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  assignees: AssigneeJoin[] | null;
};

function mapAssignees(rows: AssigneeJoin[] | null): TaskAssignee[] {
  if (!rows) return [];
  return rows
    .map((r) => (Array.isArray(r.person) ? (r.person[0] ?? null) : r.person))
    .filter((p): p is TaskAssignee => p != null);
}

function sourceMeetingTitle(
  meeting: TaskJoinedRow["source_meeting"],
): string | null {
  if (!meeting) return null;
  const one = Array.isArray(meeting) ? (meeting[0] ?? null) : meeting;
  return one?.title ?? null;
}

function mapRow(row: TaskJoinedRow): TaskRow {
  return {
    id: row.id,
    taskKind: row.task_kind,
    design: mapDesignFields(row),
    frenteId: row.frente_id,
    operationId: row.operation_id,
    areaId: row.area_id,
    area: pickOne(row.area),
    title: row.title,
    description: row.description,
    status: row.status,
    assignees: mapAssignees(row.assignees),
    parentTaskId: row.parent_task_id,
    startDate: row.start_date,
    dueDate: row.due_date,
    tags: row.tags,
    quickWinId: row.quick_win_id,
    slaIncidentId: row.sla_incident_id,
    sourceMeetingId: row.source_meeting_id,
    sourceMeetingTitle: sourceMeetingTitle(row.source_meeting),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at,
  };
}

const TASK_SELECT = `
  ${DESIGN_SELECT},
  id, frente_id, operation_id, area_id, title, description, status, parent_task_id,
  start_date, due_date, tags,
  quick_win_id, sla_incident_id, source_meeting_id,
  created_at, updated_at, completed_at,
  source_meeting:meetings!fk_tasks_source_meeting_id ( id, title ),
  area:areas!fk_tasks_area_id ( id, name ),
  assignees:task_assignees ( person:persons!fk_task_assignees_person_id (id, name, kind) )
`;

export async function listTasksByFrente(frenteId: string): Promise<TaskRow[]> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("tasks")
    .select(TASK_SELECT)
    .eq("frente_id", frenteId)
    .order("status", { ascending: true })
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error(`listTasksByFrente: ${error.message}`);
  if (!data) return [];
  const rows = data as unknown as TaskJoinedRow[];
  return rows
    .map(mapRow)
    .sort((a, b) => {
      const aDone = a.status === "done" ? 1 : 0;
      const bDone = b.status === "done" ? 1 : 0;
      return aDone - bDone;
    });
}

/**
 * Tarefas top-level (parent_task_id NULL) de uma Frente, candidatas a pai.
 * Exclui a própria task (em edição) pra não oferecer self-parent.
 */
export async function listEligibleParents(
  frenteId: string,
  excludeTaskId?: string,
): Promise<Array<{ id: string; title: string }>> {
  const supabase = await createServer();
  let query = supabase
    .from("tasks")
    .select("id, title")
    .eq("frente_id", frenteId)
    .is("parent_task_id", null)
    .order("created_at", { ascending: false });
  if (excludeTaskId) query = query.neq("id", excludeTaskId);
  const { data, error } = await query;
  if (error) throw new Error(`listEligibleParents: ${error.message}`);
  return data ?? [];
}

/**
 * Subtarefas de uma tarefa-pai — mesmo padrão/ordenação de `listTasksByFrente`.
 * Alimenta a lista inline de subtarefas na tela de edição do pai (Story2 de
 * tasks-subtask-visibility) e substitui `countSubtasks` (só contava, não
 * listava) como fonte de `childCount`.
 */
export async function listSubtasksOf(parentTaskId: string): Promise<TaskRow[]> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("tasks")
    .select(TASK_SELECT)
    .eq("parent_task_id", parentTaskId)
    .order("status", { ascending: true })
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error(`listSubtasksOf: ${error.message}`);
  if (!data) return [];
  const rows = data as unknown as TaskJoinedRow[];
  return rows
    .map(mapRow)
    .sort((a, b) => (a.status === "done" ? 1 : 0) - (b.status === "done" ? 1 : 0));
}

/**
 * Tarefas de ÁREA de uma Operação (area IS NOT NULL). RLS já esconde as áreas
 * que o usuário não pode ver (can_see_area).
 */
export async function listAreaTasksByOperation(
  operationId: string,
): Promise<TaskRow[]> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("tasks")
    .select(TASK_SELECT)
    .eq("operation_id", operationId)
    .not("area_id", "is", null)
    .order("status", { ascending: true })
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error(`listAreaTasksByOperation: ${error.message}`);
  if (!data) return [];
  return (data as unknown as TaskJoinedRow[])
    .map(mapRow)
    .sort((a, b) => (a.status === "done" ? 1 : 0) - (b.status === "done" ? 1 : 0));
}

/**
 * Count das tarefas de área de uma Operação — gate `showAreaTab` + badge da
 * op page sem buscar a lista inteira (#131). Mesmos filtros declarativos da
 * lista acima (RLS idêntica, sem pós-filtro JS): count e lista nunca divergem.
 */
export async function countAreaTasksByOperation(
  operationId: string,
): Promise<number> {
  const supabase = await createServer();
  const { count, error } = await supabase
    .from("tasks")
    .select("id", { count: "exact", head: true })
    .eq("operation_id", operationId)
    .not("area_id", "is", null);
  if (error) throw new Error(`countAreaTasksByOperation: ${error.message}`);
  return count ?? 0;
}

export async function getTask(id: string): Promise<TaskRow | null> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("tasks")
    .select(TASK_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`getTask: ${error.message}`);
  if (!data) return null;
  return mapRow(data as unknown as TaskJoinedRow);
}

export async function countAllOpenTasks(): Promise<number> {
  const { open } = await statusKeysForQueries();
  const supabase = await createServer();
  const { count, error } = await supabase
    .from("tasks")
    .select("id", { count: "exact", head: true })
    .in("status", open);
  if (error) throw new Error(`countAllOpenTasks: ${error.message}`);
  return count ?? 0;
}

// ── Tasks: visão agregada cross-Frente, filtrável por assignee ─────────────

export type TaskListFilter = "open" | "done" | "all";

export type CrossFrenteTaskRow = TaskRow & {
  frenteName: string | null;
  operationName: string;
  clientName: string;
};

type ToOne<T> = T | T[] | null;

type AssigneeLink = { person_id: string };

type CrossFrenteJoinedRow = TaskJoinedRow & {
  assigneeLinks: AssigneeLink[] | null;
  frente: ToOne<{ name: string }>;
  operation: ToOne<{
    id: string;
    name: string;
    client: ToOne<{ name: string }>;
  }>;
};

function pickOne<T>(v: ToOne<T>): T | null {
  if (!v) return null;
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

/**
 * Embed de exibição sempre completo (sem `!inner`, sem filtro por pessoa) —
 * a filtragem por responsável não vive mais no embed, vive em `.or()` +
 * `filterInheritedRows` (ver `listTasks`/`countTasks`). `assigneeLinks` é
 * um alias SEPARADO da mesma relação `task_assignees`, só com `person_id`
 * (sem atravessar `persons`) — existe só pra alimentar o teste de
 * "subtarefa órfã de responsável" sem depender da RLS de `persons`, que
 * poderia esconder um responsável de um Membro não-admin e fazer uma
 * subtarefa DELEGADA parecer sem responsável. `withAssigneeLinks` omite
 * esse embed quando não há filtro de responsável ("Todos") — ninguém lê o
 * campo nesse caminho (`filterInheritedRows` não roda, `mapCrossFrenteRow`
 * ignora), então pedir ao banco é payload sem uso.
 */
function crossFrenteSelect(withAssigneeLinks: boolean): string {
  return `
    ${DESIGN_SELECT},
    id, frente_id, operation_id, area_id, title, description, status, parent_task_id,
    start_date, due_date, tags,
    quick_win_id, sla_incident_id,
    created_at, updated_at, completed_at,
    area:areas!fk_tasks_area_id ( id, name ),
    assignees:task_assignees ( person:persons!fk_task_assignees_person_id (id, name, kind) ),
    ${withAssigneeLinks ? "assigneeLinks:task_assignees ( person_id )," : ""}
    frente:frentes!fk_tasks_frente_id ( name ),
    operation:operations!fk_tasks_operation_id!inner (
      id, name, archived_at,
      client:clients!fk_operations_client_id (name)
    )
  `;
}

/** Lista `/tasks`: só colunas usadas na linha (sem description/design payload). */
function crossFrenteListSelect(withAssigneeLinks: boolean): string {
  return `
    task_kind,
    id, frente_id, operation_id, area_id, title, status, parent_task_id,
    start_date, due_date, created_at, completed_at,
    area:areas!fk_tasks_area_id ( id, name ),
    assignees:task_assignees ( person:persons!fk_task_assignees_person_id (id, name, kind) ),
    ${withAssigneeLinks ? "assigneeLinks:task_assignees ( person_id )," : ""}
    frente:frentes!fk_tasks_frente_id ( name ),
    operation:operations!fk_tasks_operation_id!inner (
      id, name, archived_at,
      client:clients!fk_operations_client_id (name)
    )
  `;
}

/**
 * Ids de todas as tasks (qualquer status) atribuídas a `personId` — sem
 * filtro de status: a herança de visibilidade (ver `filterInheritedRows`)
 * não pode depender do status da tarefa-pai, só do status da própria linha
 * decide em qual aba ela cai.
 */
async function resolveAssignedTaskIds(
  supabase: Awaited<ReturnType<typeof createServer>>,
  personId: string,
): Promise<string[]> {
  const { data, error } = await supabase
    .from("task_assignees")
    .select("task_id")
    .eq("person_id", personId);
  if (error) throw new Error(`resolveAssignedTaskIds: ${error.message}`);
  return (data ?? []).map((r) => r.task_id);
}

/** Uma ida a `task_assignees` por pessoa por request (`listTasks` + `countTasks` + Kanban). */
const assignedTaskIdsForPerson = cache(async (personId: string): Promise<string[]> => {
  const supabase = await createServer();
  return resolveAssignedTaskIds(supabase, personId);
});

/**
 * Sob filtro de responsável P, uma linha entra se ELA MESMA está em
 * `assignedIds` (match direto) OU se o PAI está em `assignedIds` e ela não
 * tem NENHUM responsável próprio (herda visibilidade — subtarefa delegada a
 * outra pessoa não herda, só a órfã). `assigneeLinks` nunca atravessa
 * `persons`, então esse teste independe de RLS de `persons`. Fail-closed:
 * chave ausente/malformada conta como "tem responsável" (exclui), nunca
 * como "órfã" (vazaria).
 */
function filterInheritedRows<
  T extends {
    id: string;
    parent_task_id: string | null;
    assigneeLinks: AssigneeLink[] | null | undefined;
  },
>(rows: T[], assignedIds: Set<string>): T[] {
  return rows.filter(
    (r) =>
      assignedIds.has(r.id) ||
      (r.parent_task_id !== null &&
        assignedIds.has(r.parent_task_id) &&
        Array.isArray(r.assigneeLinks) &&
        r.assigneeLinks.length === 0),
  );
}

/**
 * Ids-de-P + o `.or()` de herança prontos — única fonte pra `listTasks` e
 * `countTasks` (achado do `/code-review`: a string `.or()` estava duplicada
 * nas duas, risco de divergirem numa correção futura). `ids` vazio sinaliza
 * pro caller fazer o early-return do seu próprio shape (`listTasks` → `[]`,
 * `countTasks` → `{open:0,done:0,all:0}`) em vez de rodar `.or()` com lista
 * vazia (sintaxe inválida no PostgREST).
 */
function applyTaskListScope<Q extends { eq: (column: string, value: string) => Q }>(
  query: Q,
  scope?: TaskListScope,
): Q {
  if (!scope) return query;
  if (scope.clientId) query = query.eq("operation.client_id", scope.clientId);
  if (scope.operationId) query = query.eq("operation_id", scope.operationId);
  if (scope.frenteId) query = query.eq("frente_id", scope.frenteId);
  return query;
}

async function resolveInheritanceFilter(
  assigneePersonId: string,
): Promise<{ ids: string[]; orFilter: string }> {
  const ids = await assignedTaskIdsForPerson(assigneePersonId);
  if (ids.length === 0) return { ids, orFilter: "" };
  return {
    ids,
    orFilter: `id.in.(${ids.join(",")}),parent_task_id.in.(${ids.join(",")})`,
  };
}

function mapCrossFrenteRow(row: CrossFrenteJoinedRow): CrossFrenteTaskRow {
  const frente = pickOne(row.frente);
  const operation = pickOne(row.operation);
  const client = pickOne(operation?.client ?? null);
  return {
    id: row.id,
    taskKind: row.task_kind,
    design: mapDesignFields(row),
    frenteId: row.frente_id,
    operationId: row.operation_id,
    areaId: row.area_id,
    area: pickOne(row.area),
    title: row.title,
    description: row.description ?? null,
    status: row.status,
    assignees: mapAssignees(row.assignees),
    parentTaskId: row.parent_task_id,
    startDate: row.start_date,
    dueDate: row.due_date,
    tags: row.tags ?? null,
    quickWinId: row.quick_win_id ?? null,
    slaIncidentId: row.sla_incident_id ?? null,
    sourceMeetingId: row.source_meeting_id ?? null,
    sourceMeetingTitle: sourceMeetingTitle(
      "source_meeting" in row
        ? (row as TaskJoinedRow).source_meeting
        : null,
    ),
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? row.created_at,
    completedAt: row.completed_at,
    frenteName: frente?.name ?? null,
    operationName: operation?.name ?? "—",
    clientName: client?.name ?? "—",
  };
}

/**
 * Lista tasks agregadas de todas as Frentes visíveis (RLS aplica o gating por
 * Operação). `assigneePersonId` undefined = todas; informado = só daquela pessoa.
 */
/** Reexport: definição canônica em `@/lib/tasks/tasks-page-limit` (seguro pra client). */
export { TASKS_PAGE_LIMIT } from "@/lib/tasks/tasks-page-limit";

async function assigneeCountByTaskId(
  supabase: Awaited<ReturnType<typeof createServer>>,
  taskIds: string[],
): Promise<Map<string, number>> {
  if (taskIds.length === 0) return new Map();
  const { data, error } = await supabase
    .from("task_assignees")
    .select("task_id")
    .in("task_id", taskIds);
  if (error) throw new Error(`assigneeCountByTaskId: ${error.message}`);
  const map = new Map<string, number>();
  for (const row of data ?? []) {
    map.set(row.task_id, (map.get(row.task_id) ?? 0) + 1);
  }
  return map;
}

async function filterRowsByPendency<
  T extends {
    id: string;
    parent_task_id: string | null;
    due_date: string | null;
    assigneeLinks: AssigneeLink[] | null | undefined;
  },
>(
  supabase: Awaited<ReturnType<typeof createServer>>,
  rows: T[],
  pendency: TaskPendencyFilter[],
): Promise<T[]> {
  if (pendency.length === 0) return rows;
  const needsSemResp = pendency.includes("sem_responsavel");
  if (!needsSemResp) return rows;
  const parentIds = [
    ...new Set(
      rows
        .map((r) => r.parent_task_id)
        .filter((id): id is string => id !== null),
    ),
  ];
  const countIds = [...new Set([...rows.map((r) => r.id), ...parentIds])];
  const counts = await assigneeCountByTaskId(supabase, countIds);
  const parentCounts = buildParentAssigneeCountMap(rows, counts);
  return rows.filter((r) =>
    rowMatchesPendencyFilters(
      {
        id: r.id,
        parent_task_id: r.parent_task_id,
        due_date: r.due_date,
        assigneeLinks: r.assigneeLinks,
      },
      pendency,
      parentCounts,
    ),
  );
}

function applyPendencyDbFilters<Q extends {
  in: (column: string, values: string[]) => Q;
  is: (column: string, value: null) => Q;
}>(
  query: Q,
  pendency: TaskPendencyFilter[],
  openKeys: string[],
): Q {
  if (pendency.length === 0) return query;
  query = query.in("status", openKeys);
  if (pendency.includes("sem_prazo")) {
    query = query.is("due_date", null);
  }
  return query;
}

const HOME_WAITING_CLIENT_SELECT = `
  id, frente_id, operation_id, area_id, title, status, parent_task_id,
  start_date, due_date, created_at, updated_at, completed_at,
  task_kind,
  area:areas!fk_tasks_area_id ( id, name ),
  assignees:task_assignees ( person:persons!fk_task_assignees_person_id (id, name, kind) ),
  frente:frentes!fk_tasks_frente_id ( name ),
  operation:operations!fk_tasks_operation_id!inner (
    id, name, archived_at,
    client:clients!fk_operations_client_id (name)
  )
`;

/**
 * Home admin: `waiting_client` em operações ativas (inclui tarefas de área —
 * paridade com `listTasks("open")`). Ordem final = stalled em `buildHomeWaitingClientPresentation`.
 * Select enxuto (sem description/design).
 */
export async function listOpenWaitingClientTasksForHome(): Promise<
  CrossFrenteTaskRow[]
> {
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("tasks")
    .select(HOME_WAITING_CLIENT_SELECT)
    .eq("status", "waiting_client")
    .is("operation.archived_at", null)
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(TASKS_PAGE_LIMIT);
  if (error) {
    throw new Error(`listOpenWaitingClientTasksForHome: ${error.message}`);
  }
  const rows = (data ?? []) as unknown as CrossFrenteJoinedRow[];
  return rows.map(mapCrossFrenteRow);
}

export async function countOpenWaitingClientTasks(): Promise<number> {
  const supabase = await createServer();
  const { count, error } = await supabase
    .from("tasks")
    .select(
      "id, operation:operations!fk_tasks_operation_id!inner(archived_at)",
      { count: "exact", head: true },
    )
    .eq("status", "waiting_client")
    .is("operation.archived_at", null);
  if (error) {
    throw new Error(`countOpenWaitingClientTasks: ${error.message}`);
  }
  return count ?? 0;
}

export async function listTasks(
  filter: TaskListFilter,
  assigneePersonId?: string,
  scope?: TaskListScope,
  pendency: TaskPendencyFilter[] = [],
  options?: TaskListQueryOptions,
): Promise<CrossFrenteTaskRow[]> {
  if (pendency.length > 0 && filter === "done") return [];

  const supabase = await createServer();
  const needsAssigneeLinks =
    Boolean(assigneePersonId) || pendency.includes("sem_responsavel");
  let query = supabase
    .from("tasks")
    .select(crossFrenteListSelect(needsAssigneeLinks));

  // Tarefa de Operação arquivada some. Join via OPERAÇÃO, não via Frente:
  // `tasks.operation_id` é NOT NULL (20260610140001:16) e cobre os dois tipos de
  // tarefa, enquanto `frentes!inner` derrubaria toda tarefa de área (`frente_id`
  // nulo, Inv. 15) da tela, em silêncio.
  // O `!inner` no embed é obrigatório: sem ele o supabase-js descarta este filtro.
  query = query.is("operation.archived_at", null);
  query = applyTaskListScope(query, scope);
  query = applyTaskListDeliveryOnly(query, options);

  // Herança de visibilidade: subtarefa sem responsável próprio aparece
  // quando a tarefa-pai bate o filtro de P, mesmo sem responsável dela
  // mesma (dryos-debug: /tasks perdia subtarefas nascidas sem responsável).
  // Sem `assigneePersonId` ("Todos"), nada disso roda — comportamento
  // preservado.
  let assignedIds: Set<string> | null = null;
  if (assigneePersonId) {
    const { ids, orFilter } = await resolveInheritanceFilter(assigneePersonId);
    if (ids.length === 0) return [];
    assignedIds = new Set(ids);
    query = query.or(orFilter);
  }

  const { open: openKeys, done: doneKeys } = await statusKeysForQueries();
  if (pendency.length > 0) {
    query = applyPendencyDbFilters(query, pendency, openKeys);
    if (filter === "done") return [];
  } else if (filter === "open") query = query.in("status", openKeys);
  else if (filter === "done") {
    query = doneKeys.length === 1
      ? query.eq("status", doneKeys[0]!)
      : query.in("status", doneKeys);
  }

  // Ordenação toda no banco: com teto, reordenar em JS depois do fetch
  // reordenaria só a fatia trazida, não o conjunto.
  //
  // Em "todas", `completed_at` entra como chave primária com nulos primeiro —
  // o trigger `manage_task_completed_at` garante que ele é NULL exatamente
  // enquanto a tarefa não está `done`, então isso é "aberta antes de
  // concluída". Nas abas "open"/"done" todas as linhas têm a mesma
  // done-ness, então a chave seria inerte e fica de fora.
  if (filter === "all") {
    query = query.order("completed_at", { ascending: true, nullsFirst: true });
  }

  // `filterInheritedRows` roda DEPOIS do `.limit()`: pode descartar linha
  // dentro da janela de 200 (filha delegada que só matchou por
  // `parent_task_id.in`), então a fatia final pode ficar menor que o teto
  // mesmo havendo mais elegíveis logo depois do corte. Aceito pelo volume
  // do produto — não é o defeito que esta função existe pra resolver
  // (ver `.specs/features/tasks-subtask-visibility/design.md`, D2).
  const { data, error } = await query
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(TASKS_PAGE_LIMIT);
  if (error) throw new Error(`listTasks: ${error.message}`);
  if (!data) return [];

  const rows = data as unknown as CrossFrenteJoinedRow[];
  let filtered = assignedIds ? filterInheritedRows(rows, assignedIds) : rows;
  filtered = await filterRowsByPendency(supabase, filtered, pendency);
  return filtered.map(mapCrossFrenteRow);
}

/** Total elegível na lista com filtros de pendência (truncamento e mensagens vazias). */
export async function countListTasks(
  filter: TaskListFilter,
  assigneePersonId?: string,
  scope?: TaskListScope,
  pendency: TaskPendencyFilter[] = [],
  options?: TaskListQueryOptions,
): Promise<number> {
  if (pendency.length === 0) {
    const all = await countTasks(assigneePersonId, scope, options);
    return all[filter];
  }
  if (filter === "done") return 0;
  const supabase = await createServer();
  const { open: openKeys } = await statusKeysForQueries();

  let assignedIds: Set<string> | null = null;
  let orFilter = "";
  if (assigneePersonId) {
    const inh = await resolveInheritanceFilter(assigneePersonId);
    if (inh.ids.length === 0) return 0;
    assignedIds = new Set(inh.ids);
    orFilter = inh.orFilter;
  }

  let countQuery = supabase
    .from("tasks")
    .select(COUNT_SELECT)
    .is("operation.archived_at", null);
  countQuery = applyTaskListScope(countQuery, scope);
  countQuery = applyTaskListDeliveryOnly(countQuery, options);
  if (orFilter) countQuery = countQuery.or(orFilter);
  countQuery = applyPendencyDbFilters(countQuery, pendency, openKeys);

  const { data, error } = await countQuery;
  if (error) throw new Error(`countListTasks: ${error.message}`);
  if (!data) return 0;
  let filtered = assignedIds
    ? filterInheritedRows(data as unknown as CountJoinedRow[], assignedIds)
    : (data as unknown as CountJoinedRow[]);
  filtered = await filterRowsByPendency(supabase, filtered, pendency);
  return filtered.length;
}

export type KanbanTasks = {
  tasks: CrossFrenteTaskRow[];
  /** Abertas além do teto (`TASKS_PAGE_LIMIT`) ficaram de fora. */
  openTruncated: boolean;
  /** Concluídas recentes além do teto ficaram de fora. */
  doneTruncated: boolean;
};

/**
 * Dados do Kanban: abertas (todo/doing/blocked) + concluídas com
 * `completed_at >= doneSinceIso`. Mesmos filtros de `listTasks` (escopo,
 * responsável com herança, Operação arquivada some). Duas consultas, cada
 * uma com teto `TASKS_PAGE_LIMIT` (pede +1 linha só pra saber se cortou) —
 * evita combinar o `.or()` de status com o `.or()` de herança do responsável.
 */
export async function listKanbanTasks(
  assigneePersonId: string | undefined,
  scope: TaskListScope | undefined,
  doneSinceIso: string,
  pendency: TaskPendencyFilter[] = [],
): Promise<KanbanTasks> {
  const supabase = await createServer();

  let assignedIds: Set<string> | null = null;
  let orFilter = "";
  if (assigneePersonId) {
    const inh = await resolveInheritanceFilter(assigneePersonId);
    if (inh.ids.length === 0) {
      return { tasks: [], openTruncated: false, doneTruncated: false };
    }
    assignedIds = new Set(inh.ids);
    orFilter = inh.orFilter;
  }

  const needsAssigneeLinks =
    Boolean(assigneePersonId) || pendency.includes("sem_responsavel");
  const base = () => {
    let q = supabase
      .from("tasks")
      .select(crossFrenteSelect(needsAssigneeLinks))
      .is("operation.archived_at", null);
    q = applyTaskListScope(q, scope);
    if (orFilter) q = q.or(orFilter);
    return q;
  };

  const { open: openKeys, done: doneKeys } = await statusKeysForQueries();
  const openBase = () => {
    let q = base().in("status", openKeys);
    if (pendency.length > 0) {
      q = applyPendencyDbFilters(q, pendency, openKeys);
    }
    return q;
  };
  const doneQuery = () => {
    let q = base().gte("completed_at", doneSinceIso);
    return doneKeys.length === 1
      ? q.eq("status", doneKeys[0]!)
      : q.in("status", doneKeys);
  };

  const [openRes, doneRes] = await Promise.all([
    openBase()
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(TASKS_PAGE_LIMIT + 1),
    doneQuery()
      .order("completed_at", { ascending: false })
      .limit(TASKS_PAGE_LIMIT + 1),
  ]);
  const firstErr = openRes.error ?? doneRes.error;
  if (firstErr) throw new Error(`listKanbanTasks: ${firstErr.message}`);

  const openRows = (openRes.data ?? []) as unknown as CrossFrenteJoinedRow[];
  const doneRows = (doneRes.data ?? []) as unknown as CrossFrenteJoinedRow[];
  const openTruncated = openRows.length > TASKS_PAGE_LIMIT;
  const doneTruncated = doneRows.length > TASKS_PAGE_LIMIT;
  const openSlice = openRows.slice(0, TASKS_PAGE_LIMIT);
  const doneSlice = doneRows.slice(0, TASKS_PAGE_LIMIT);
  const openFiltered = assignedIds
    ? filterInheritedRows(openSlice, assignedIds)
    : openSlice;
  const openPendency = await filterRowsByPendency(
    supabase,
    openFiltered,
    pendency,
  );
  const doneFiltered = assignedIds
    ? filterInheritedRows(doneSlice, assignedIds)
    : doneSlice;
  const merged = [...openPendency, ...doneFiltered];
  return {
    tasks: merged.map(mapCrossFrenteRow),
    openTruncated,
    doneTruncated,
  };
}

const COUNT_SELECT = `
  id, parent_task_id, status, due_date, operation_id, frente_id,
  assigneeLinks:task_assignees ( person_id ),
  operation:operations!fk_tasks_operation_id!inner ( archived_at, client_id )
`;

type CountJoinedRow = {
  id: string;
  parent_task_id: string | null;
  status: TaskStatus;
  due_date: string | null;
  assigneeLinks: AssigneeLink[] | null;
};

/**
 * "Todos" (sem `assigneePersonId`) não precisa de herança — mantém o
 * caminho original: 3 `count:'exact', head:true` em paralelo, sem
 * materializar linha nenhuma. Com responsável, precisa aplicar a MESMA
 * `resolveInheritanceFilter` + `filterInheritedRows` de `listTasks` (o
 * Postgres não sabe filtrar "subtarefa sem responsável" sozinho) — isso
 * exige buscar linhas de verdade (sem `head:true`), então esse branch fica
 * mais caro que o de "Todos", mas só ele. Achado do `/code-review`: uma v1
 * deste fix trocava os dois branches por um único fetch sem `head:true`,
 * varrendo toda task não-arquivada do sistema mesmo em "Todos" — regressão
 * de performance que este split evita. Sem teto no branch com responsável:
 * `truncated = counts[filter] > tasks.length` (`TasksList.tsx`) continua
 * comparando "total elegível" com "o que a página mostra".
 */
export async function countTasks(
  assigneePersonId?: string,
  scope?: TaskListScope,
  options?: TaskListQueryOptions,
): Promise<{ open: number; done: number; all: number }> {
  const supabase = await createServer();

  const { open: openKeys, done: doneKeys, catalog } = await statusKeysForQueries();

  if (!assigneePersonId) {
    const base = () => {
      let q = applyTaskListScope(
        supabase
          .from("tasks")
          .select(
            "id, operation:operations!fk_tasks_operation_id!inner(archived_at, client_id)",
            { count: "exact", head: true },
          )
          .is("operation.archived_at", null),
        scope,
      );
      return applyTaskListDeliveryOnly(q, options);
    };
    const doneCountQuery = () =>
      doneKeys.length === 1
        ? base().eq("status", doneKeys[0]!)
        : base().in("status", doneKeys);
    const [openRes, doneRes, allRes] = await Promise.all([
      base().in("status", openKeys),
      doneCountQuery(),
      base(),
    ]);
    const firstErr = openRes.error ?? doneRes.error ?? allRes.error;
    if (firstErr) throw new Error(`countTasks: ${firstErr.message}`);
    return {
      open: openRes.count ?? 0,
      done: doneRes.count ?? 0,
      all: allRes.count ?? 0,
    };
  }

  const { ids, orFilter } = await resolveInheritanceFilter(assigneePersonId);
  if (ids.length === 0) return { open: 0, done: 0, all: 0 };
  const assignedIds = new Set(ids);

  let countQuery = supabase
    .from("tasks")
    .select(COUNT_SELECT)
    .is("operation.archived_at", null)
    .or(orFilter);
  countQuery = applyTaskListScope(countQuery, scope);
  countQuery = applyTaskListDeliveryOnly(countQuery, options);
  const { data, error } = await countQuery;
  if (error) throw new Error(`countTasks: ${error.message}`);
  if (!data) return { open: 0, done: 0, all: 0 };
  const filtered = filterInheritedRows(data as unknown as CountJoinedRow[], assignedIds);
  const open = filtered.filter((r) => isOpenStatus(r.status, catalog)).length;
  const done = filtered.filter((r) => isDoneStatus(r.status, catalog)).length;
  return { open, done, all: filtered.length };
}

/**
 * Contagens X/Y de subtarefas por tarefa-mãe (todas as filhas no banco, sem filtro de aba).
 * Uma consulta agregada; RLS aplica o mesmo gating da lista.
 */
export async function getSubtaskTotalsByParentIds(
  parentIds: string[],
): Promise<Record<string, { done: number; total: number }>> {
  if (parentIds.length === 0) return {};
  const supabase = await createServer();
  const { catalog } = await statusKeysForQueries();
  const { data, error } = await supabase
    .from("tasks")
    .select("parent_task_id, status")
    .in("parent_task_id", parentIds);
  if (error) throw new Error(`getSubtaskTotalsByParentIds: ${error.message}`);
  const out: Record<string, { done: number; total: number }> = {};
  for (const row of data ?? []) {
    const parentId = row.parent_task_id;
    if (!parentId) continue;
    const acc = (out[parentId] ??= { done: 0, total: 0 });
    acc.total += 1;
    if (isDoneStatus(row.status as TaskStatus, catalog)) acc.done += 1;
  }
  return out;
}

export async function countMyOpenTasks(personId: string): Promise<number> {
  const { open } = await statusKeysForQueries();
  const supabase = await createServer();
  const { count, error } = await supabase
    .from("tasks")
    .select(
      "id, task_assignees!inner(person_id), operation:operations!fk_tasks_operation_id!inner(archived_at)",
      { count: "exact", head: true },
    )
    .eq("task_assignees.person_id", personId)
    .is("operation.archived_at", null)
    .in("status", open);
  if (error) throw new Error(`countMyOpenTasks: ${error.message}`);
  return count ?? 0;
}
