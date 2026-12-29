/**
 * Plano de ondas de ida ao Supabase na página `/tasks` (lista padrão:
 * clique no menu, sem filtros de escopo/pendência na URL, sem `?task=`).
 *
 * Contagem: cada `createServer()` + round-trip Supabase = 1 consulta.
 * `getUser`/`getProfile`/`getTaskStatusCatalog` já deduplicam por request via
 * `React.cache`. Proxy (C1) fora deste escopo.
 */
export type TasksPageQueryPlan = {
  waves: number;
  /** Consultas Supabase no pior caminho da função da página (sem proxy). */
  supabaseRoundTrips: number;
  notes: string[];
};

/** Baseline documentada em velocidade.md (main b2bf5c8, item C2). */
export const TASKS_PAGE_QUERY_PLAN_BEFORE: TasksPageQueryPlan = {
  waves: 8,
  supabaseRoundTrips: 10,
  notes: [
    "getUser → profiles (requireProfile)",
    "listTaskScopeFilterOptions em série antes do lote principal",
    "listTasks: task_assignees + catálogo + tasks",
    "countTasks: task_assignees (de novo) + catálogo + tasks/contagens",
    "countListTasks repete countTasks sem pendência",
    "buildTasksListPresentation: subtarefas → eventos em série",
  ],
};

/** Após C2 só em /tasks (esta branch). */
export const TASKS_PAGE_QUERY_PLAN_AFTER: TasksPageQueryPlan = {
  waves: 5,
  supabaseRoundTrips: 7,
  notes: [
    "Onda 1: getUser + profiles (cache)",
    "Onda 2: lote paralelo — scope options, listTasks, countTasks, persons, assignees, panel?",
    "task_assignees deduplicado (cache por personId); countList reusa counts",
    "Onda 3: presentation — subtarefas ‖ eventos waiting_client",
    "Onda 4 (opcional): painel geral após getTask",
    "listTasks: select enxuto (sem description/design payload)",
  ],
};