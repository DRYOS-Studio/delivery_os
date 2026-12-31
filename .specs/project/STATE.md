# State

**Last Updated:** 2026-10-16
**Current Work:** `clients-delete-diagnostic` (issue #168, branch `feat/clients-delete-diagnostic`) — exclusão de diagnóstico de gestão com confirmação modal, Server Action `deleteDiagnosticAction`, componente `DeleteDiagnosticButton` integrado ao relatório (`ManagementDiagnosticReport`), ao wizard (`ManagementDiagnosticWizard`) e ao perfil do cliente (`ClientDiagnosticSection`).

**Anteriormente:** `clients-management-diagnostic` (issue #166, PR #167 **MERGED**) — integração do Diagnóstico de Gestão (13 dimensões, 61 perguntas, 23 sinais de alerta, cálculo de maturidade 1-5, plano de ação priorizado) ao cadastro do cliente. Migration `20261016110000_management_diagnostics.sql` aplicada no banco de produção (Supabase `tmsaucxoeqpfluzwrwkc`), motor de cálculo TypeScript implementado, wizard de 15 passos com autosave, tela de relatório com radar SVG e integração em `/clients/[id]`. Typecheck, build e deploy Vercel 100% concluídos. Ver AD-020.

**Anteriormente:** `tasks-subtask-visibility` (issue #163) — subtarefa sem
responsável herda visibilidade da tarefa-pai em `/tasks`; tela de edição da
tarefa-pai lista as subtarefas inline. Ver AD-019. MERGED (#164).

**Anteriormente:** `operation-lifecycle-archive` (issue #159, branch
`feat/operation-lifecycle-archive`) — encerrar e arquivar Operação/Cliente.
**MERGED** (#160, #162). Ver AD-018.

**Anteriormente:** `task-count-consistency` (issue #136, branch `fix/task-count-consistency`) — a Pill de tarefas abertas na lista de Frentes contava subtarefa (`operations.ts`) e o header do detalhe não (`[fid]/page.tsx:48`). Unificado na regra do header: **subtarefa não conta**. Embed passa a trazer `parent_task_id`; `countOpenTasksByFrente` (órfã) removida — não podia virar fonte única porque `getOperation` traz todas as Frentes numa query só e usá-la por Frente seria N+1. ⚠️ O bug era **latente**: produção tem 17 tarefas e **zero** subtarefas, então as duas telas concordavam. Divergência provada via SQL simulado (3 pais + 3 subtarefas: regra antiga 5, nova 2, header 2). `docs/workflows/tarefas.md` reconciliado (tabela de contagens + remoção do parágrafo que documentava a divergência como intencional).

**Nesta mesma sessão (todos MERGED):** #135 docs-reconcile (issue #134) · #146 `.gitignore` do `.claude/settings.json` (issue #144) · #147 bump `next` 16.2.6→16.3.2, zera 4 high do npm audit (issue #140) · #148 security headers em `next.config.ts` — CSP/HSTS/frame-ancestors/nosniff + `no-referrer` no `/public` (issue #139) · #149 open redirect nos 3 pontos de redirect pós-login (issue #137) — `//evil.com`, `/\evil.com` **e** `/<TAB>/evil.com` passavam; fix delega ao parser de URL em vez de checar prefixo. Repo passou a **público** (Vercel `dryos-studio` está no Hobby, que não deploya repo privado de org — ver issue #145).

**Anteriormente:** `docs-reconcile` (issue #134, branch `chore/docs-reconcile`) — reconciliação da documentação, sem tocar `src/` nem `supabase/`: PRD e mockup movidos pra `docs/` (executa o que o `SETUP.md` — removido nesta mesma mudança — já mandava; destrava 12 refs canônicas), Pill 5→6 variantes corrigido em 6 docs vivos (`ok` existe desde sempre no código), `docs/workflows/tarefas.md` reescrito contra o código real (o doc afirmava `frente_id NOT NULL` e "não existe tarefa órfã", contra o invariante 15), README trocado do boilerplate do `create-next-app` por descrição real, `SETUP.md` removido (bootstrap concluído). Registro datado (`docs/audits/`, `.specs/features/*`) deliberadamente NÃO reconciliado — era verdade na data. Achado de código anotado pro próximo pipeline: pill de tarefas abertas na lista de Frentes conta subtarefa (`operations.ts:297`) e o header do detalhe não (`[fid]/page.tsx:48`); `countOpenTasksByFrente` é código morto.
**Anteriormente:** `perf-queries` (issue #131, **PR #132 MERGED** 2026-06-11) — tema 3 (último) da auditoria, achados #9–#15 — ver AD-017. Pipeline COMPLETO: gates the-fool (Specify 4 MAJOR+8 MINOR; Design 1 BLOCKER+4 MAJOR+4 MINOR) + code-review 7 ângulos (2 bugs: getProfile engolia erro de query e o cache memoizava admin→member; TabPendingIndicator com gap fantasma + conflito w-0/w-1.5 — ambos corrigidos; +7 melhorias aplicadas: onda única de shell, agregado no Promise.all do dashboard, recurrence=mensal no agregado, exhaustiveness guard, caption "mostrando N de M", buttonClassName compartilhado, requireAdminAction delega). Semântica PostgREST de embed aninhado PROVADA via API real com user QA (pruning de op arquivada; paridade old vs new row-sets PASS). Runtime no preview: link válido 200 + team prod==preview PASS; expirado 404 com copy pública + touch null; after() registra acesso pós-resposta. Fixtures 100% limpas. Advisors: só residuais aceitos do AD-015. Migration `20260611155226_hot_fk_indexes` aplicada (types: no-op, índice não muda schema de dados). Anteriormente: `public-surface-fixes` (issue #129, **PR #130 MERGED** 2026-06-11) — ver AD-016; migration aplicada, runtime validado contra preview Vercel (tudo PASS); E2E de UI opcional pelo usuário (upload com select, toggle, pills). Anteriormente: `rls-hardening` (issue #127, branch `feat/rls-hardening`) — migration `20260611040158_rls_hardening` **aplicada em produção e validada** (bypass tests 3 personas via SQL com rollback; advisors security zeraram os 3 lints-alvo; residual aceito = 7 helpers `authenticated` + leaked-password-protection). Origem: auditoria full `docs/audits/AUDIT-2026-06-11.md` (achados #1 storage bucket-only, #2 catálogos ALL/true, #8 search_path) — 3 high, 16 medium; temas restantes pra próximos specs: **superfície pública** (#3 limit-before-filter no next moves, #6 visibility de anexos, #7 expires_at, #20 op arquivada) e **perf de queries** (#9–#15: N+1 dashboard, scans org-wide no public report, índices FK, React.cache, Suspense). dryos-pipeline completo (2 gates the-fool: Specify APPROVE-WITH-FIXES 3 MAJOR+7 MINOR; Design APPROVE-WITH-FIXES 2 MAJOR+3 MINOR — ambos verificaram contra banco vivo). Pendente: smoke E2E na Vercel pelo usuário (upload/download/delete de anexo como membro, CRUD catálogo como admin) + merge do PR. Anteriormente: `areas-as-access-groups` — **COMPLETE** (AD-014, reverte AD-013). 3 PRs mergeados: #118 backend (enum `task_area`→FK `area_id`, tabelas `areas`/`area_clients`/`area_operations`, funções `area_can_reach_operation`/`is_area_granted`/`user_in_area`, `can_read_operation` reescrita sem recursão, RLS de concessão em ~12 tabelas, decisão/reunião `interno` não vaza pra área), #120 admin (`/admin/areas` hub: CRUD de áreas + matriz de membros; `/admin/areas/[areaId]`: concessões cliente/operação via MultiSelect), #122 painel read-only (`canWriteOperation`=`can_see_operation` gateia controles de escrita; leitor de área vê painel sem botões). dryos-pipeline completo (2 gates the-fool no Specify+Design). **Follow-up #124** (M2): membro de área cria/edita as próprias tarefas de área pela UI (botão por `is_area_granted`, `/areas/new` requireUser + dropdown filtrado por `listCreatableAreasForOperation`); apagar fica admin-only. + hardening `area_can_reach_operation` exige `archived_at IS NULL` (READ+WRITE consistentes, invariante 04/12). Falta só validação E2E na Vercel pelo usuário. Anteriormente: `tasks-multi-assignee-subtasks` — issue #102, 2 PRs stacked. Reverte AD-013 → ver AD-014. Hotfix prévio mergeado (PR #116): constantes de área movidas pra `src/lib/utils/areas.ts` (fronteira client/server quebrava build Vercel). Anteriormente: `tasks-multi-assignee-subtasks` — issue #102, 2 PRs stacked. **PR-A** `feat/tasks-multi-assignee` (#103): múltiplos responsáveis (todos iguais). Nova junção `task_assignees(task_id,person_id)` PK composto, FKs CASCADE, RLS espelha tasks via task→frente→operation. Backfill dos `assignee_person_id` → junção, depois **drop** da coluna (fonte única). Migration `20260610120000_task_assignees.sql`. Queries: `TaskRow.assignees: {id,name}[]`; filtro `/tasks` por pessoa usa embed `!inner` (+`.eq("assignees.person_id")`), display usa embed normal; counts via `task_assignees!inner`. Actions: `syncAssignees` (delete+insert) no create/update; validator `assignee_person_ids` (array). UI: TaskForm/TaskQuickCreateForm com checkboxes; TaskListItem grupo de avatares; MyTaskListItem nomes concatenados. Sintaxe dos 3 selects PostgREST validada via REST anon → 200. **PR-B** `feat/tasks-subtasks` (stacked sobre A): subtarefas pai→filho 1 nível. Coluna `tasks.parent_task_id` self-FK CASCADE + CHECK anti-self + trigger `enforce_task_parent` (BEFORE INS/UPD OF parent_task_id,frente_id; `SET search_path=''`): barra 2 níveis, exige mesma Frente, barra pai-com-filhas virar filha. Migration `20260610130000_task_subtasks.sql`. **Sem rollup de status** (pai/filhas independentes; UI só mostra "m/n subtarefas"). Helpers `listEligibleParents(frenteId,exclude?)` + `countSubtasks(parentId)`. TaskForm ganha select "Tarefa-pai" (escondido em edição se a task já tem filhas); new page lê `?parent=` (atalho "+ subtarefa" no TaskListItem). TasksSection agrupa pai→filhas (filha órfã sob filtro cai como top-level); contador via `subtaskTotals` computado no frente page sobre lista completa; contagem de Frente (totalOpen/Done/All) passa a excluir subtarefas. Trigger testado via DO block (5 asserções OK). `get_advisors` só warnings pré-existentes em ambos. **Decisões:** ver AD-011 (junção, sem principal) + AD-012 (subtarefa 1 nível, CASCADE, sem rollup). Anteriormente (MERGED #101): `tasks-start-date` — branch `feat/tasks-start-date`, issue #100. Adiciona `start_date` (data de início) à tabela `tasks`, ao lado de `due_date`. Migration `20260603191700_tasks_add_start_date.sql` (aplicada via MCP): coluna `date` nullable + CHECK `check_tasks_start_before_due` (`start_date IS NULL OR due_date IS NULL OR start_date <= due_date`) + COMMENT. Types regenerados. `queries/tasks.ts`: `TaskRow.startDate` + `start_date` no `TaskJoinedRow`, nos 2 SELECTs e nos 2 mappers. `validators/task.ts`: `start_date` optionalDate + `.refine` (início ≤ prazo, path start_date → erro mapeado pro campo). `actions/tasks.ts`: parse + insert + update. Forms `TaskForm` e `TaskQuickCreateForm` ganharam campo "Data de início" (grid com Prazo; Tags virou linha própria). Exibição: `MyTaskListItem` (/tasks) mostra `· início DD/MM` na linha meta; `TaskListItem` (lista por Frente) mostra `início DD/MM` abaixo do pill de prazo. `get_advisors` só acusou warnings pré-existentes (nada do change). Anteriormente (MERGED #99): `tasks-quick-create` — branch `feat/tasks-quick-create`, issue #98. Criação de tarefa direto de `/tasks`: botão "Criar tarefa" (Plus, variant sage, visível p/ todo user — `createTaskAction` usa `requireUserAction`, não admin) no PageHeader → rota `/tasks/new`. Form `TaskQuickCreateForm` (client) com cascade Operação→Frente: select de Frente desabilitado até escolher Operação, opções filtradas client-side via `watch("operation_id")`+`useMemo`; troca de Operação reseta `frente_id` (register onChange→setValue). Campos core (título, descrição, status, responsável, prazo, tags); **Quick Win/Incidente SLA fora de escopo** (dependem da Operação, ficam no form de edição por Frente). Reusa `createTaskAction(frenteId, fd)`; sucesso → push `/tasks`. Nova query `listOperationsWithFrentes()` em `queries/operations.ts` (RLS-safe, operações não-arquivadas c/ frentes ativas, omite op sem frente — alimenta cascade sem round-trip). Empty-state quando user não tem Operação com Frente. Sem migration. Anteriormente (MERGED #97): `tasks-assignee-filter` — branch `feat/tasks-assignee-filter`, issue #96. Evolui `minhas-tasks` numa visão geral "Tasks": rota `/me/tasks` → `/tasks`, nav label "Minhas Tasks" → "Tasks". Novo dropdown de responsável (pessoas internas + "Todos") no topo. Default = minhas tarefas (resolve `profile.personId`; cai pra "Todos" quando o vínculo é null — desarma o empty-state do AD-010). Sem migration (filtra `assignee_person_id` existente). Query: `listMyTasks`/`countMyTasks` → `listTasks(filter, assigneePersonId?)`/`countTasks(assigneePersonId?)`; tipos `MyTaskFilter`→`TaskListFilter`, `MyTaskRow`→`CrossFrenteTaskRow`; select ganhou join do assignee p/ mostrar responsável no modo "Todos". `countMyOpenTasks` (badge do nav = minhas abertas) inalterado. Componentes: `MyTasksList`→`TasksList` + novo `TasksToolbar` (client, select + tabs preservando params via useSearchParams); `MyTaskListItem` ganhou prop `showAssignee`. Anteriormente: `minhas-tasks` — branch `feat/minhas-tasks`, sem issue (decisão do usuário). Realiza o "/tasks cross-Frente view por assignee" que o spec de `tasks` deixou pra v2. Nova coluna `profiles.person_id` (FK persons, SET NULL, backfill por email) liga login → Pessoa interna. Página `/me/tasks` lista tasks atribuídas a mim agregadas de todas as Frentes/Operações; default só abertas, tabs open/done/all. Query `listMyTasks` + `countMyTasks`/`countMyOpenTasks` em `queries/tasks.ts` (join aninhado frente→operation→client). Componentes `MyTasksList` + `MyTaskListItem`. Nav leaf "Minhas Tasks" (ListChecks) com count de abertas. Empty state quando `person_id` null. ⚠️ Gotcha: backfill só casou `rafaelemeth@gmail.com` (seed person Rafael); os users reais `rafael@dryos.com.br` e `gabriela@dryos.studio` ficaram com `person_id` NULL → veem empty state até admin vincular. Anteriormente: `discord-notifications` — COMPLETE (issue #90). Outbound de eventos críticos via n8n (Frente parada + SLA estourado). Nova coluna `operations.notification_webhook_url` (per-Op, NULL = no-op). Nova tabela `notifications_log` (audit + dedup window 24h, admin-only RLS). Módulo `src/lib/notifications/` com types canônicos (payload v1 versionado), dispatcher fire-and-forget (timeout 10s, sempre loga), detectores (frente-stale via cron + sla-breach helper puro). Cron diário `/api/cron/notifications` (Vercel cron schedule `0 11 * * *` UTC = 08:00 BRT) com auth via `CRON_SECRET`. SLA breach também dispara sync no `createIncidentAction` + `updateIncidentAction` via `maybeNotifySlaBreach` (fire-and-forget). UI: nova seção "Integrações" no `OperationForm` com campo URL. Doc `payload-v1.md` pro time do n8n implementar o fluxo. Anteriormente: `mobile-responsive` — COMPLETE (issue #86, PRs #87 + #88 + #89). App agora navegável em mobile/tablet sem zoom horizontal. PR-A: `MobileShell` (Client) wrappa Sidebar (Server) com top-bar mobile + drawer slide-in (ESC/backdrop/click-outside/auto-close on navigate); sidebar refatorada pra componente puro. PR-B: novo `MobileListItem` reusável (5 slots: title/subtitle/pills/meta/trailingValue); 3 tabelas viram card list abaixo de md; 4 grids 12-col (FrentesListSection, CostsTab, AllocationsSection, TaskListItem) stack via `flex-col + md:grid` + truque `md:contents` pra pills cluster. PR-C: PageHeader actions `flex-wrap`, MetricCard responsive text size, HomeSidebar grid em tablet, AddOperationMemberForm stack mobile, TabsNav snap-scroll. DS SKILL ganhou seção canônica "Mobile patterns" (Shell drawer + Listas responsivas + Grids responsivos + PageHeader actions). Anteriormente: `home-dashboard` — COMPLETE (issue #84, PR #85). Home (`/`) reescrita como dashboard grid 2 colunas, role-aware.

Anteriormente: `operation-members` — COMPLETE (issue #80, PRs #81 + #82 + #83). Home (`/`) reescrita como dashboard grid 2 colunas, role-aware: faixa de KPIs no topo (`HomeKpiStrip` — admin 6 cards c/ MRR+Margem, member 4 sem financeiro), coluna principal (tabs funcionais via `?status=` + Atenção + `OperationsGrid`), sidebar (`HomeSidebar` — vilões da carteira/ops + Quick Wins 30d). Reusa `getDashboardSummary`/`getTopVillainsByFrequency` (RLS-safe). Componentes novos: HomeKpiStrip, HomeStatusTabs, OperationsGrid, HomeSidebar + helper `normalizeStatusFilter`. `/admin/dashboard` inalterado. Anteriormente: `operation-members` — COMPLETE (issue #80, PRs #81 + #82 + #83). Gating de visibilidade por Operação: tabela `operation_members(profile_id, operation_id)` + helpers `is_admin()`/`can_see_operation()`; member só vê Operações atribuídas, admin vê tudo. RLS reescrita em ~20 tabelas (diretas via `operation_id`, allocations/tasks via frente, clients/persons/profiles cascateadas). UI admin em `/operations/[id]/settings/members` (add/remove). Estados vazios diferenciados admin vs member. Catálogos (villains/service_products/quick_win_catalog) ficam globais. Também: provisionados 2 users via SQL (Gabriel=member, Gabriela=admin) — vide memory `dryos-dev-workflow-quirks` pro gotcha de `auth.identities` + tokens NULL. Anteriormente: #76 catalog-view-toggle (PR #77), #64 quick-wins-catalog (PR #75). **Catalog-admin (Semana 04) COMPLETE.** Próximos: integrações n8n (`tally-webhook`, `discord-notifications`, `sla-incidents-ingest`), `dark-mode`, `polish-migration`.

---

## Recent Decisions (Last 60 days)

### AD-021: Hospedagem migra da Vercel para AWS Amplify Gen 3 (2026-12-30)

**Contexto.** Conta da Vercel bloqueada (HTTP 402), app fora do ar. Issue #294, spec em `.specs/features/amplify-migration/`.

**Decisões.**
1. Build pelo adapter oficial com versão fixa (`amplify.jsonc`). Cabeçalhos seguem em `next.config.ts`.
2. Crons passam ao `pg_cron` (SQL em `docs/migrations-pending/`). As rotas param de iniciar envios aos 25 s e 35 s porque o host corta em 60 s.
3. Todos os segmentos dinâmicos de um mesmo nível usam o mesmo nome. `[taskId]` e `[tid]` juntos passavam no build e davam 500 em todas as rotas no `next start` e no artefato do Amplify (`src/app/dynamic-segments.test.ts`).
4. `/api/mcp`, `/api/cron/*`, `/api/webhooks/*` e `/api/integrations/ntfy` saem do matcher do `src/proxy.ts` para não contar execução em dobro. As rotas do Google Calendar continuam nele porque autenticam por sessão.
5. Fontes servidas de `src/fonts/`. O `next/font/google` falhava de forma intermitente no build quando o Google respondia URLs com `&` (vercel/next.js#99114), inclusive no primeiro build do Amplify.
6. `after()` e promessa solta foram medidos no Amplify em 2026-12-30: 12 s de trabalho após a resposta terminaram em 5 de 5 chamadas. O WhatsApp de atribuição fica como está.

### AD-020: Diagnóstico de Gestão em 13 dimensões integrado ao cadastro do cliente (2026-10-16)

**Contexto.** O diagnóstico anterior em `/clients/[id]/diagnostic` era um formulário minimalista de 3 campos (notas, produto recomendado, data). A metodologia operacional canônica da DRYOS conta com um questionário de maturidade completo (Ops & Finance) de 13 dimensões, 61 perguntas, 23 sinais de alerta, notas normalizadas (0 a 100), níveis de maturidade (1 a 5) e plano de ação priorizado (Quick Wins 30d, Estruturação 90d e Consolidação 6-12m), cujo protótipo em HTML existia isolado salvando apenas em localStorage.

**Decisões.**
1. **Extensão da tabela `diagnostics` com colunas JSONB**: Em vez de criar 61 colunas relacionais rígidas, adicionamos `profile_data`, `answers`, `na_answers`, `computed_scores`, `flags` e `action_plan` como JSONB, e removemos a constraint `UNIQUE(client_id)` para permitir histórico de diagnósticos e reavaliações periódicas.
2. **Cálculos Server-Side Determinísticos**: O motor de cálculo TypeScript em `src/lib/utils/management-diagnostic.ts` reproduz com 100% de fidelidade a matemática do protótipo e é invocado tanto no cliente (para feedback interativo no wizard) quanto na Server Action `saveManagementDiagnosticAction` antes de persistir, garantindo integridade dos dados no banco.
3. **Wizard Interativo com Autosave**: 15 etapas (Identificação, 13 Dimensões e Conclusão), com suporte a debounce de salvamento (`status = 'draft'`), navegação fluida em sidebar no desktop e seleção responsiva em mobile, integrado aos tokens do Design System DRYOS (Tailwind 4, Funnel Display, Onest, pílulas canônicas).
4. **Relatório Executivo Integrado**: Visualização completa em `/clients/[id]/diagnostic` com Gauge, Nível, Gráfico Radar SVG responsivo, Top 3 Pontos Fortes e Lacunas Críticas, Sinais de Alerta com tags de criticidade, Plano de Ação em 3 colunas e formatação limpa de impressão (`@media print` para A4). Seção de diagnóstico em `/clients/[id]` atualizada com preview rico dos resultados mais recentes.

### AD-019: Subtarefa herda visibilidade de responsável do pai; lista inline reaproveita `TaskListItem` (2026-09-03)

**Contexto.** Causa raiz provada via `/dryos-debug`: `/tasks` filtra por
responsável com `task_assignees!inner` (`tasks.ts:261-276,333-334`) — como
subtarefa nasce sem responsável (`TaskForm.tsx:103`), ela some da visão
default ("eu") mesmo quando a tarefa-pai é do usuário. Segundo sintoma:
`.../tasks/[tid]/edit` computa `countSubtasks` só pra gating de
"virar pai de outra task", nunca renderiza as filhas.

**Decisões.**

1. **Herança só para subtarefa órfã de responsável**, não um OR geral pai↔filha
   — subtarefa com responsável PRÓPRIO Q≠P não herda (evita vazar trabalho
   explicitamente delegado pra dentro do filtro "eu"). Resolvido via lookup
   separado (`task_assignees.person_id = P` → ids) + `.or("id.in,parent_task_id.in")`
   numa ÚNICA query (ordenação/limit no banco preservados) + filtro pós-fetch
   em JS sobre um embed DEDICADO `assigneeLinks:task_assignees(person_id)`
   — nunca atravessa `persons`, porque `person_id` é coluna própria da
   junção. Levou 3 rodadas de gate: v1 filtrava o array de EXIBIÇÃO (que já
   ia pra `persons`, RLS podia zerar pra Membro não-admin → subtarefa
   delegada parecia órfã); v2 trocou pra "linha crua" mas ainda embedava
   `persons` dentro dela, só adiando a mesma pergunta; v3 (final) usa um
   alias que não embeda `persons` em nenhum nível — a pergunta "RLS zera o
   embed?" deixa de fazer sentido porque não há RLS de `persons` envolvida.
   Guard fail-closed: chave ausente/malformada é tratada como "tem
   responsável" (exclui), nunca como "órfã" (vazaria). Evitado: duas queries
   mescladas em JS (quebraria a ordenação global por `due_date` que existe
   por causa do teto de 200) e RPC/view SQL nova (não pedida — custo de
   migration + regen de types pro volume declarado, não porque fosse
   inexpressável em SQL).
2. **Herança independe do status do PAI** — o lookup de ids-de-P NÃO filtra
   por status; quem decide a aba (Abertas/Concluídas/Todas) é o status da
   PRÓPRIA subtarefa. Motivo: pai `done` não pode apagar do radar uma filha
   ainda `todo`.
3. **`countTasks` abandona `count:'exact',head:true` SÓ no branch com
   responsável** — achado do `/code-review` na Fase 4: a v1 deste fix trocava
   os dois branches (com e sem responsável) por um único fetch sem
   `head:true`, então "Todos" (o caso mais comum, sem filtro) passava a
   varrer toda task não-arquivada do sistema a cada load — regressão de
   performance que a spec/design não pediam. Fix: "Todos" mantém os 3
   `count:'exact',head:true` originais; só com responsável (`resolveInheritanceFilter`
   + `filterInheritedRows`, mesmo mecanismo de `listTasks`) busca linhas de
   verdade, porque o Postgres não sabe aplicar sozinho "sem responsável".
   Badge e lista nunca divergem sob herança (mesma resolução de ids + mesmo
   filtro nos dois), e os 3 números do toolbar nascem consistentes entre si
   por construção.
4. **Lista de subtarefas na tela do pai reaproveita `TaskListItem`** (mesmo
   componente da tela da Frente), sem componente novo read-only — vem de
   graça com `StatusCycleButton`/`DeleteTaskButton`(admin)/indent, é a
   paridade que já existe em outro lugar, não escopo novo. Pulada quando a
   própria task já é subtarefa (`parentTaskId !== null`) — reflete o
   invariante de hierarquia de 1 nível no código, não confia em "a query
   retornaria vazio de qualquer jeito".
5. **Fora de escopo, registrado (não resolvido nesta feature):** indent/badge
   de subtarefa em `MyTaskListItem` (`/tasks` fica com pai e filha
   visualmente idênticos — aceitável no volume atual, ~5 tarefas); badge
   "Tasks" da Sidebar (`countMyOpenTasks`) continua com o join estrito e
   pode divergir do subtítulo da própria página `/tasks`.

Gates: fool-gate Specify rodou 2x (rodada 1: 3 BLOCKER — ambiguidade
status-do-pai, dimensão "subtarefa com responsável próprio" sem AC,
contradição sobre `TaskListItem` ser read-only; rodada 2: PASS, 5 WARN
aceitos/registrados acima). Design rodou 4x (design-gate PASS na 1ª correção;
fool-gate 3 BLOCKER seguidos, todos sobre a mesma pergunta — "o teste de
órfã pode vazar via RLS de `persons`?" — até a solução final (embed dedicado
`assigneeLinks`, nunca atravessa `persons`) eliminar a pergunta em vez de
argumentar sobre ela). `/code-review` na Fase 4 achou regressão real
(`countTasks` virando fetch completo até em "Todos") + duplicação de `.or()`
— corrigidas. Release gate (conformance) achou doc-sync: `tarefas.md` ficou
descrevendo o `countTasks` de query única depois que o `/code-review` já
tinha dividido em 2 branches — corrigido junto com a divergência nova
badge-do-nav vs `/tasks` (item 5 acima), que ficou sem menção na tabela de
contagens do doc até essa rodada.

**Não verificado ao vivo (leitura, não execução):** se `assigneeLinks`
chega como array no payload real do PostgREST pra este projeto (sem acesso
Supabase MCP a este projeto na sessão). O guard fail-closed protege contra
vazamento se a chave vier ausente, mas nesse caso a herança (a razão da
feature existir) fica quebrada em silêncio. Verificar manualmente antes de
considerar AC1 do Story1 fechado — ver `.specs/features/tasks-subtask-visibility/tasks.md` T6.

### AD-018: Encerrar ≠ arquivar — status terminal, cascata em SQL e guard de admin no banco (2026-08-30)

**Contexto.** Não havia caminho na UI para encerrar um projeto nem arquivar um Cliente. `operation_status` não tinha estado terminal (6/6 ops em prod estavam `em_operacao`), e a cadeia de arquivamento tinha beco sem saída: `frenteHasActiveAllocations` contava qualquer alocação que já tivesse existido — em prod as 13 alocações estavam sem `end_date`, então nenhuma Frente com gente alocada era arquivável. Quando bloqueava, o botão sumia do DOM sem motivo.

**Decisões.**

1. **Dois eixos, não um.** `status` = ciclo de vida do negócio (`concluida`/`cancelada` novos); `archived_at` = visibilidade. Operação terminal sai dos **agregados** e **continua nas listas** — filtrar status na lista faria a Operação encerrada sumir antes de poder ser arquivada, recriando o beco sem saída com outro nome.
2. **Cascata em função SQL, não em Server Action.** O cliente Supabase JS não abre transação; escritas soltas deixam Frente arquivada com alocação aberta. 8 funções + 1 trigger.
3. **`is_admin()` dentro da função, além do guard na action.** A RLS de UPDATE em `operations`/`frentes`/`allocations` é `can_see_operation`, ou seja **qualquer membro passa**. Demonstrado no stack local: removido o guard, um membro não-admin arquivou a Operação inteira via RPC. `SECURITY DEFINER` proibido.
4. **Fonte única do status** ancorada no enum gerado (`operation-status.ts`). União escrita à mão compila e fica cega a valor novo no banco — verificado.
5. **MRR e custo entram no mesmo PR.** `getTopClientsByMRR` e `getActiveOperationsMonthlyCostsTotal` decidiam "ativa" só por `archived_at`. Corrigir só a receita deixaria `monthlyMarginTotal` com receita nova e custo velho — medido: 6000 em vez de 9000, pior que o estado anterior.
6. **Cancelar revoga link público; concluir não.** Trigger `AFTER UPDATE`, com `WHEN` em status **e** em `archived_at`: a cascata escreve `archived_at` e nunca `status`, então um `WHEN` só de status não dispararia no arquivamento.
7. **Tarefa de Operação arquivada some das 4 superfícies de contagem** (KPI do painel, `/tasks`, paginação, badge do nav), via join pela **Operação** — join pela Frente derrubaria tarefa de área. Escopo que entrou porque o arquivamento *manifesta* a incoerência: era latente enquanto nada era arquivado.
8. **Restore item a item, nunca em cascata** — sem coluna de proveniência não dá pra saber quem foi arquivado pela cascata.

**Ambiente de prova (achado que vale registrar).** O Supabase MCP conecta como `supabase_read_only_user`, com `rolbypassrls = true` e sem poder virar `authenticated` — asserção rodada por ali prova um caminho que nenhum caller de produção usa. Branching exige plano Pro. A prova saiu no **stack local**, com `BEGIN; SET LOCAL ROLE authenticated; request.jwt.claims`, onde a RLS de fato morde.

### AD-017: Perf de queries — agregação server-side, cache per-render e boundaries seletivos (2026-06-11)

**Decision:** Issue #131 (audit #9–#15): (1) **Custos**: core multi-op em `operation-costs.ts` — 3 queries fixas (`Promise.all`) filtradas server-side via embed `!inner` com `operation.archived_at IS NULL` (payload constante, **não** `.in(K uuids)`); função pura `computeBreakdown` compartilhada dashboard/single-op = paridade de KPI por construção; iteração sobre o resultado de `operations` (op ativa sem rows contribui com fixed cost); caminho single-op NÃO filtra archived (comportamento atual preservado). (2) `listPublicTeam` escopada server-side (mesmo padrão do AD-016). (3) **Waterfall público**: `after()` pro touch (agendado só pós-resolve; janela residual com `notFound()` posterior aceita — `after` roda mesmo assim, doc do Next), `fetchOperationTiming` dentro do `Promise.all`; semântica deliberada: `last_accessed_at` = page view (download não toca). (4) `React.cache` em `getUser`/`getProfile` com **getProfile delegando ao getUser cacheado** (sem delegação seriam 2 entradas de cache); `require*` fora do wrapper. (5) Migration com 5 índices FK quentes. (6) **Op page em 2 ondas** (gates → shell+tab ativa): badges SEMPRE de counts `head:true` (badge de `lista.length` com `limit 20` flip-flopa entre tabs — BLOCKER do gate); `costsBreakdown` só pra admin; 4 counts novos por domínio; `prefetch={false}` no TabsNav (prefetch full re-executava a page ~9×/visita e suprimia o `useLinkStatus`). (7) **Boundaries**: regra dura "nenhum `loading.tsx` ancestral de página searchParams-driven" (tabs E filtros flashariam skeleton) → skeletons só em detalhe sem searchParams; `error.tsx` root (erro de layout/Sidebar não é pego pelo boundary do segmento) + `(app)` + público neutro; `not-found.tsx` global neutro + público próprio.
**Reason:** Padrões que degradam com crescimento (3×K queries, scan org-wide por view pública, 2-3 auth calls/render, 21 queries por troca de tab) + zero feedback de navegação/erro.
**Trade-off:** Sem skeleton em listas filtráveis e dashboard (flash em filtro é pior); clique de tab paga 1 RTT sem prefetch (compensado pelo batch ~3× menor); badge de eventos passa a mostrar total real (não capped em 40) — correção deliberada.
**Impact:** Sem mudança de schema além de índices. Gates: Specify 4 MAJOR+8 MINOR, Design 1 BLOCKER+4 MAJOR+4 MINOR, todos incorporados. coupling-analysis dispensado: refactor preserva assinaturas públicas (`getOperationMonthlyCosts` intacta), sem fronteira de módulo nova.

### AD-016: Superfície pública endurecida — resolver null-contract + visibility de anexo (2026-06-11)

**Decision:** Issue #129 (audit #3/#6/#7/#20): (1) `getPublicLinkByToken` vira **ponto único de validade** — embeda `operations.archived_at`, retorna `null` pra revogado/expirado (`isLinkExpired`, `<` estrito em epoch, helper único compartilhado com a UI de admin)/operação arquivada; página e rota de download checam só `!link`; `touchPublicLinkAccess` nunca roda pra link morto; `archivedAt` REMOVIDO de `PublicOperationView`+pill do `PublicHero` (codificavam o contrato antigo). (2) `attachments.visibility` (`attachment_visibility`, default `cliente`): lista e download públicos filtram `cliente`; **regra composta** com gate de meeting (E — deliberadamente diferente de decisions, que é independente); upload com select; pill via `VISIBILITY_LABEL/VARIANT` canônicos + toggle (`setAttachmentVisibilityAction` com `.select().maybeSingle()` → `not_found`, confirm ao expor); rota de download com **404 uniforme** (403 do gate de meeting era oráculo). (3) `fetchUpcomingTasks` filtra por operação server-side (`frentes!fk_tasks_frente_id!inner`) antes do `limit(20)` — guard JS mantido como defesa em profundidade contra regressão de embed.
**Reason:** Relatório do cliente omitia tarefas silenciosamente (limit global antes do filtro); anexo de operação não tinha como ser interno; `expires_at` era coluna morta; link sobrevivia ao archive.
**Trade-off:** Default `cliente` no backfill = acervo existente continua público (remediação: toggle + revisão manual). Anexo de meeting `cliente`+meeting `cliente` é baixável-mas-não-listado (pré-existente, documentado no DATABASE_SCHEMA pra não "redescobrir"). Toggle não é admin-only (membro pode expor — RLS `attachments_scoped_update` já permitia; confirm adicionado).
**Impact:** Migration `20260611130334`. Validado contra preview Vercel com fixtures (25 tasks cross-op, link expirado, op arquivada fake, anexo interno fake — tudo PASS, cleanup zero resíduo). Gates: Specify 4 MAJOR+3 MINOR; Design 3 MAJOR+2 MINOR; code-review 2 bugs (toggle preso em busy, activeCount ignorando expiry) + DS/copy fixes — todos aplicados.

### AD-015: RLS do banco endurecido pra igualar a action layer (2026-06-11)

**Decision:** Migration única `20260611040158_rls_hardening` (issue #127): (1) policies de `storage.objects` escopadas por operação — prefixo `<operation_id>/` parseado com **CASE+regex antes do cast** (path malformado = deny-all pra todos) e gated por `can_see_operation` (espelha a tabela `attachments`; **não** `can_read_operation` — área não lê storage, AD-014); sem policy UPDATE (status quo: move/copy dessincronizam `storage_path`). (2) Catálogos (`quick_win_catalog`, `service_products`, `villains`): SELECT aberto, INSERT/UPDATE `is_admin()`, DELETE sem policy (Inv. 06 enforced no banco). (3) `SET search_path=public` nas 6 funções flagadas. (4) `rls_auto_enable`+`ensure_rls` (event trigger que auto-habilita RLS em tabela nova — vivia só no banco) **versionados** verbatim; REVOKE EXECUTE de anon nos 9 SECURITY DEFINER, de **PUBLIC+authenticated** nas 2 funções de trigger; `ALTER DEFAULT PRIVILEGES` **GLOBAL** (`REVOKE ... FROM PUBLIC` + `GRANT ... TO service_role`) fecha recorrência — função nova nasce `{postgres=X, service_role=X}`, validado com probe (convenção nova na skill dryos-conventions: helper de RLS novo precisa de GRANT authenticated explícito; função de trigger não precisa de grant; gotcha do code-review: entrada por-schema NÃO remove o built-in PUBLIC EXECUTE — só a global substitui).
**Reason:** Auditoria AUDIT-2026-06-11 (achados high #1/#2 + #8): action layer impecável mas o RLS confiava que ninguém fala com a API do Supabase direto — membro com JWT lia/deletava storage de qualquer operação e deletava catálogos.
**Trade-off (aceito, gate MAJOR-1):** DELETE de storage fica `can_see_operation` (membro pode deletar anexo da própria operação via API, UI restringe a admin) — apertar quebraria o rollback de upload do `uploadAttachmentAction` (`.catch()` engoliria a regressão). Residual de advisors: 7 `authenticated_secdef` (helpers de RLS, inerente). Descoberta de plataforma: `storage.protect_delete` bloqueia DELETE direto via SQL pra todos (caminho real = Storage API).
**Impact:** Checklist da auditoria: A3/A9/D1-policies viram PASS. Gotcha pra futuras migrations: `REVOKE FROM anon` é no-op se PUBLIC mantém o grant implícito — revogar dos dois.

### AD-014: Áreas viram grupos de acesso escopado read-only — SUCEDE AD-013 (2026-06-10)

**Decision:** Reverte o escopo global do AD-013. "Área" deixa de ser enum-rótulo e vira **grupo de acesso dinâmico**: tabela `areas` (CRUD admin, cs/fin/jur viram seeds arquiváveis), concessão em 2 níveis (`area_clients` + `area_operations`), vínculo `profile_areas` migra enum→FK `area_id`, `tasks.area`→`tasks.area_id`. Quem é da área **lê** (read-only) o painel operacional dos clientes/operações concedidos via `can_read_operation` reescrita (`can_see_operation OR is_area_granted`). Núcleo: função-base `area_can_reach_operation(area_id,op_id)` **pura** (não toca `tasks` → sem recursão de RLS, owner `postgres` tem BYPASSRLS). Tarefa de área agora gateada por **área + concessão** (não mais global). Decisões/reuniões pra área: só `visibility='cliente'` (não vaza `interno`). Escopo de leitura: operação/frentes/tarefas de entrega/decisões+reuniões(cliente)/vilões/quick-wins/SLA/briefing/pessoas internas. **Fora:** diagnóstico (pré-venda sensível), custos, public_links (token), anexos (Storage MVP). Exceção ao read-only: área gere o próprio bucket de tarefa de área (CUD onde concedida).
**Reason:** Usuário pediu áreas criáveis pela UI + acesso por cliente/projeto (não "toda a carteira"). 2 gates the-fool: B1 (RLS de decisions/meetings nunca filtrou visibility p/ leitor não-cliente → vazaria interno), B2 (concessão tem que ser fonte única, senão decorativa), M1 (design vazava diagnóstico/briefing além do spec → diagnóstico cortado, briefing mantido a pedido), M2 (escrita de tarefa de área = exceção legítima).
**Trade-off:** Migração enum→FK é a parte arriscada (type `task_area` em 9 pontos: coluna, PK, função, 3 triggers, CHECK, 2 índices) — ordem obrigatória drop policies→drop funções→DDL→seed→recriar. RLS com OR de 2 junções por linha (índices mitigam; reavaliar se carteira crescer). Specs em `.specs/features/areas-as-access-groups/`.
**Impact:** Invariante 15 do CLAUDE.md muda (`area`→`area_id`); `docs/DATABASE_SCHEMA.md` ganha 3 tabelas. 3 migrations planejadas (M-A tabelas, M-B enum→FK, M-C RLS grants).

### AD-013: Tarefas de área (CS/Financeiro/Jurídico) — escopo global + opção B read-only (2026-06-10)

**Decision:** Tarefas transversais por área, no nível da Operação. `tasks` vira XOR — entrega (`area NULL` + Frente, visível à Operação) OU área (`area` setada + `frente_id NULL`, visível a admin + `profile_areas` da área, **escopo global**). Após red-team (`the-fool`) no PR #110: (opção **B**, read-only) a área passa a **ler** Operação/Cliente/Pessoa das suas tarefas via `can_read_operation` aplicado só nos SELECT de `operations`/`clients`/`persons` — escrita continua só `can_see_operation`. `area` imutável após criação (trigger); responsável só pessoa interna (RLS); `/public` filtra `area IS NULL`; KPI de entrega do dashboard exclui área.
**Reason:** Usuário precisa de tarefas que não sejam "de conhecimento total da Operação". Global porque CS/Fin/Jur são back-office da carteira inteira. Read-only na opção B pra não dar à área poder de escrita em operação que não é dela (furo que o the-fool pegou).
**Trade-off:** Membro de área lê o contexto (op/cliente/responsável) das suas tarefas mas NÃO o resto da operação (frentes/decisões) — se quiserem "leitor pleno da operação", estender `can_read_operation` às demais tabelas. Ex-membro de área cujo row em `profile_areas` não foi removido mantém acesso global (furo #4 → fechar com remove + audit no PR2). Migrations `20260610140000/140001/140002`. PR #110 = backend; PR2 = admin de áreas; PR3 = UI.

### AD-012: Subtarefa é hierarquia de 1 nível, CASCADE, sem rollup de status (2026-06-10)

**Decision:** Relação entre tarefas = subtarefas (pai→filho), NÃO dependências. `tasks.parent_task_id` self-FK `ON DELETE CASCADE`. Trigger `enforce_task_parent` trava em 1 nível (sem subtarefa-de-subtarefa) e exige mesma Frente. Pai e filhas têm status independentes — sem rollup; UI mostra só "m/n subtarefas".
**Reason:** Pedido do usuário com restrição "não complicar". Subtarefa é mais intuitiva que dependência; 1 nível + sem rollup evita lógica de grafo e de auto-completar. CASCADE casa com o modelo (task não é auditada como Decisão).
**Trade-off:** Deletar pai apaga filhas (perda controlada, aceita). Contagem de Frente passou a excluir subtarefas pra não inflar "abertas". Filha órfã sob filtro de status cai como top-level no render.
**Impact:** Migration `20260610130000`. Helpers `listEligibleParents`/`countSubtasks`. Se um dia precisar de dependências reais (A bloqueia B), é feature nova — não estender este modelo.

### AD-011: Múltiplos responsáveis via junção `task_assignees`, sem principal, dropa coluna single (2026-06-10)

**Decision:** Responsáveis de Task viram N:N "todos iguais" via `task_assignees(task_id, person_id)`. Backfill do `assignee_person_id` e **drop** da coluna — junção é fonte única, sem "responsável principal".
**Reason:** Pedido do usuário (trabalho em dupla sem duplicar task). Manter a coluna + junção = duas fontes da verdade (anti-padrão que os invariantes barram). Filtro `/tasks` por pessoa vira "está entre os responsáveis" via PostgREST `!inner`.
**Trade-off:** Drop irreversível pós-merge (backfill roda antes do drop na mesma migration). Filtro com `!inner` poda o avatar group pra pessoa filtrada — aceitável (você filtrou por ela).
**Impact:** Migration `20260610120000`. `TaskRow.assignees[]`. Forms com checkboxes. RLS da junção espelha tasks via task→frente→operation.

### AD-010: Link usuário→pessoa via `profiles.person_id`, não match por email em runtime (2026-05-29)

**Decision:** "Minhas Tasks" resolve "quem sou eu" via coluna explícita `profiles.person_id` (FK → persons, ON DELETE SET NULL), não casando email em runtime. Email só alimenta o backfill da migration.
**Reason:** Match por email é frágil — Pessoa sem email (ex: Gabi no seed) some; homônimos colidem. Coluna explícita é fonte da verdade, gerenciável por admin (RLS UPDATE já é admin-only).
**Trade-off:** Exige vincular cada user à sua Pessoa. Backfill por email cobre só quem tem email batendo; resto vê empty state até vínculo manual. No banco vivo, só `rafaelemeth@gmail.com` casou — `rafael@dryos.com.br`/`gabriela@dryos.studio` precisam de UPDATE manual.
**Impact:** `person_id` mora em `profiles` (1:1 com auth.users). Próximo passo natural (fora deste escopo): tela admin pra editar o vínculo, ou backfill SQL dos users reais.

### AD-001: Skills movidas pra `.claude/skills/<name>/SKILL.md` (2026-05-15)

**Decision:** `dryos-conventions-SKILL.md` e `dryos-design-system-SKILL.md` movidos da raiz pros caminhos canônicos do CLAUDE.md (`.claude/skills/dryos-conventions/SKILL.md`, `.claude/skills/dryos-design-system/SKILL.md`).
**Reason:** Alinhar com referência do CLAUDE.md e permitir descoberta automática do agente.
**Trade-off:** Histórico git tem rename, mas mantém continuidade via `git log --follow`.
**Impact:** Skills passam a ser carregadas automaticamente quando o pattern bater.

### AD-002: CLAUDE.md expandido com 8 blocos da Casa Financeira (2026-05-15)

**Decision:** Trazidos pro DRYOS, com adaptação de razões/conteúdo: `tlc-spec-driven` obrigatório antes de code change; Invariantes de implementação (14 regras duras); Server Actions com `ActionResult<T>`; Migration conventions detalhadas; Antes de criar tabela (checklist 3 buscas); Issue antes de PR; Documentação como contrato; MCP tools listados.
**Reason:** Mesmas dores do outro projeto (17+ entidades, regras sutis, RLS universal). Padrões maduros valem trazer com adaptação, não verbatim.
**Trade-off:** CLAUDE.md cresceu de 186 → 404 linhas; ainda dentro de margem útil. Cerimônia maior por mudança de código (tlc-spec-driven obrigatório), aceito pelo usuário.
**Impact:** Toda mudança de código agora abre com `Skill: tlc-spec-driven`. Schema obrigado a `COMMENT ON TABLE` + RLS + FK nomeada na mesma migration.

### AD-009: Adiar `bitwarden-integration` pra v2 (2026-05-15)

**Decision:** Tirar a feature `bitwarden-integration` do escopo da semana 1. Tabela `credentials` (que apontaria pro Bitwarden) também sai do MVP — entra junto quando o cofre real for definido.
**Reason:** Bitwarden Teams (US$ 4/usuário/mês) é custo evitável no estágio atual. Decisão 03 do PRD já antecipou: "Vaultwarden self-host fica como alternativa pra v2 se mensalidade incomodar." Princípio 01 ("sistema é mapa, não cofre") permanece intacto — apenas pula a integração inicial.
**Trade-off:** Operação aberta vai ter aba/seção "Credenciais" vazia ou hidden até v2. Quando voltar: avaliar Bitwarden Free pessoal (só solo), Vaultwarden self-host (precisa VPS), ou Bitwarden Teams (pagar).
**Impact:** Cronograma sem 1 reduzido a `week-01-setup` ✅ + `auth`. ROADMAP atualizado movendo `bitwarden-integration` pra Future Considerations. CLAUDE.md mantém o princípio mas linha "Cofre senhas | Bitwarden Teams" do stack table fica como aspiração não-imediata.

### AD-008: Vercel deploy live em delivery-os-phi.vercel.app (2026-05-15)

**Decision:** Deploy de produção via integração GitHub→Vercel; trigger automático em push pra `main`. Projeto Vercel `delivery-os` em `rafaelemeths-projects` (team Pro), Node 24.x. Alias produção: `delivery-os-phi.vercel.app`.
**Reason:** Cumpre item de validação do PR #2 (run em URL pública); habilita demo + smoke test E2E daqui em diante.
**Trade-off:** **Gotcha encontrada e corrigida**: quando o projeto foi importado no dashboard, `main` ainda só tinha docs (sem `package.json`). Vercel salvou `framework: null` no projeto. Mesmo após o merge do PR #2 com o app Next.js completo, o framework continuou `null` → todos os paths retornavam 404 (até `/favicon.ico`), mesmo com build verde. Fix: dashboard → Project Settings → Framework Preset → **Next.js** → Save → Redeploy. **Lição**: importar projeto Vercel ANTES do `main` ter código quebra detecção.
**Impact:** Build atual 6s (Turbopack), TTFB 65ms (CDN edge gru1), HTML 8077b. Pending: `NEXT_PUBLIC_APP_URL` nas envs da Vercel ainda em branco — preencher com `https://delivery-os-phi.vercel.app` na próxima sessão antes de habilitar link público.

### AD-007: Pivot pra Supabase remoto (projeto `Delivery OS` `tmsaucxoeqpfluzwrwkc`) (2026-05-15)

**Decision:** Usar projeto remoto `Delivery OS` (criado pelo usuário no dashboard, org Altis Lisboa, região `us-east-2`, Postgres 17.6.1.121) em vez de local Docker (B-002). Migration aplicada via MCP. Types regenerados via MCP. `gen:types` script atualizado pra `--project-id tmsaucxoeqpfluzwrwkc`.
**Reason:** Docker Desktop quebrou (`unable to start`, I/O error ao baixar image). Pivot pro remoto desbloqueou imediatamente; e remoto vai precisar existir mesmo pra deploy futuro.
**Trade-off:** Schema testes (T9b) rodam contra DB de produção (sem branch/clone). Pra dev mais agressivo (refactor de schema), considerar Supabase branches (`create_branch` MCP) na sem 2+. Região `us-east-2` (não `sa-east-1` como a `Radar Altis`) — latência levemente maior pro BR, aceito.
**Impact:** `.env.local.example` aponta pro URL real (`tmsaucxoeqpfluzwrwkc.supabase.co`). Cliente Supabase (`src/lib/db/client.ts`) lê de env vars. Migration `20260515000001_initial_schema.sql` aplicada com `success: true`. Bateria de invariantes 5/5 OK_rejected. Types gerados em `src/lib/db/types.ts`.

### AD-006: Manter `AGENTS.md` gerado pelo create-next-app (2026-05-15)

**Decision:** Manter o `AGENTS.md` gerado pelo bootstrap (1 bloco curto avisando "This is NOT the Next.js you know — read node_modules/next/dist/docs/"). Sobrescrever apenas o `CLAUDE.md` mínimo gerado pelo `@AGENTS.md`; o nosso (404 linhas) prevalece.
**Reason:** Aviso do framework é válido — Next 16 tem breaking changes. Vou consultar `node_modules/next/dist/docs/` antes de escrever código Next sensível a versão (routing, fetching, caching).
**Trade-off:** Mais 1 arquivo na raiz pra checar; trivial.
**Impact:** Antes de tarefas com APIs Next sensíveis, ler `node_modules/next/dist/docs/`. CLAUDE.md custom mantido.

### AD-005: Aceitar Next.js 16 + Tailwind 4 (em vez de 15 + 3) (2026-05-15)

**Decision:** Bootstrap com versões current (Next 16.2.6, Tailwind 4) em vez de pinar 15 + 3. Skill `dryos-design-system` adaptada: tokens viram bloco `@theme inline { ... }` em `globals.css` em vez de `tailwind.config.ts`.
**Reason:** create-next-app@latest entrega 16 + 4. Pinar versões antigas só pra casar com snippet desatualizado de skill é dívida invertida. Tailwind 4 CSS-first é mais limpo. Risco de breaking change em Next 16 é mitigado por consultar `node_modules/next/dist/docs/`.
**Trade-off:** Skill `dryos-design-system` precisou ser revisada (seção "Tailwind config" → "@theme block"). Task T5 do week-01-setup foi merged com T4 (um arquivo: `globals.css` com vars + `@theme`).
**Impact:** Sem `tailwind.config.ts` na raiz. Adicionar token novo = adicionar linha em `:root` + linha em `@theme inline`. Documentação atualizada no mesmo commit (regra "documentação como contrato").

### AD-004: Supabase local via Docker pro desenvolvimento da semana 1 (2026-05-15)

**Decision:** `supabase init && supabase start` no worktree. Migration aplicada localmente via `supabase db reset` ou `supabase migration up`. Types gerados via CLI local. Decisão de projeto remoto adiada.
**Reason:** Autônomo, não bloqueia. Mais rápido pra iterar. Sem custo de criar projeto Supabase ainda na fase de bootstrap.
**Trade-off:** Antes de fazer deploy, vai precisar de projeto remoto (criar via MCP ou usar existente).
**Impact:** T9/T10 da week-01-setup rodam local; instalação do Supabase CLI vira pré-req (Bash detecta e instala se necessário). Adiciona Docker como dependência implícita do ambiente dev.

### AD-003: Schema dedicado vs `public` no Supabase — usar `public` (2026-05-15)

**Decision:** DRYOS usa `public`. Projeto Supabase é dedicado, não compartilhado com outros apps.
**Reason:** Sem necessidade de isolamento de schema (não há outros apps no mesmo projeto). Casa Financeira usa `casa_financeira` porque divide projeto com Radar Altis — não é o caso aqui.
**Trade-off:** Se um dia precisar dividir o projeto Supabase com outro app, teremos que migrar tudo pra um schema dedicado. Risco baixo.
**Impact:** Migrations qualificam tabelas como `public.<nome>` (default). Sem helper `cf(supabase)`.

---

## Active Blockers

_None._

## Pendências da auditoria AUDIT-2026-06-11

Os 3 temas priorizados estão COMPLETE e mergeados: RLS hardening (PR #128, AD-015), superfície pública (PR #130, AD-016), perf de queries (PR #132, AD-017) — cobrem os 3 high + os 7 mediums de perf. Os achados abaixo ficaram **conscientemente fora de escopo** e seguem abertos (registrados, sem trabalho iniciado). Cada um vira um tema novo de `/dryos-pipeline` quando priorizado. Detalhe e evidência (file:line) em `docs/audits/AUDIT-2026-06-11.md`.

| # | Sev | Tema | Recomendação resumida |
|---|-----|------|------------------------|
| 16 | medium | Security headers | Produção só tem HSTS — falta CSP, X-Frame-Options/frame-ancestors, nosniff, Referrer-Policy. Bloco `headers()` no `next.config.ts`, prioridade na superfície `/public` |
| 17 | medium | Dep vuln | `next` depende de `postcss` vulnerável (2 moderate no `npm audit`). Bump do `next` pra release corrigida |
| 18 | medium | DS tokens | Cores hardcoded fora dos tokens (`text-[#5C8866]`, gradiente `#2a4d39`, defaults em charts) em `PublicVillainsList`, `PublicReportHero`, `HorizontalBarChart`, `Sparkline`. Promover mid-tone a token ou derivar |
| 19 | medium | RLS / dado comercial | `operations` SELECT ampliado a `can_read_operation` expõe a linha inteira (preço, recorrência) a QUALQUER área com concessão, não só Financeiro. View sem colunas comerciais p/ leitura de área, OU aceitar+documentar o trade-off |
| 21 | medium | Perf | `listTasks` (visão cross-frente) sem `.limit()` com embed de 3 níveis; tabs done/all degradam primeiro. Paginação (`.range()`) ou cap |
| — | low | Higiene | `resolveEmails` = N chamadas Auth API por render ×4 (resolver via tabela `profiles`); `listProfiles` sequencial; advisors `auth_rls_initplan` ×4 + `multiple_permissive_policies` ×3; leaked-password-protection desabilitada; índices nunca usados ×7; token público em path de URL; cron sem comparação constant-time + `e.message` no 500; exports mortos; doc drift (CLAUDE.md princípio 9 diz 5 Pills, real são 6) |

Follow-ups técnicos levantados durante o tema de perf (não são achados da auditoria, mas vizinhos): allocation com `start_date` futuro entra no custo (mudar altera KPI — decidir como domínio); `todayISO()` UTC nas queries vs local-tz nos forms `CostForm`/`QuickWinForm` (divergência de "hoje" entre 21h-00h BRT — consolidar em `utils/date`); tab eventos sem paginação (limit 20 + caption por enquanto); `(app)/not-found.tsx` com chrome interno (hoje a 404 logada é a global).

## Resolved Blockers

### B-002: Docker Desktop unable to start ✅ RESOLVED 2026-05-15

**Discovered:** 2026-05-15 durante T9 (apply local migration).
**Impact:** `supabase start` falhou ao baixar image do Postgres (I/O error + Docker Desktop unable to start). Bloqueou T9/T10/T11.
**Resolution:** Pivot pra Supabase remoto (AD-007). Migration aplicada via MCP `apply_migration` no projeto `Delivery OS` (`tmsaucxoeqpfluzwrwkc`). Types gerados via MCP `generate_typescript_types`. Docker não é mais dependência do fluxo de dev/setup (pode virar relevante de novo em sem 2 se a gente quiser branch isolada local).

### B-001: Supabase MCP — projeto-alvo não definido ✅ RESOLVED 2026-05-15

**Discovered:** 2026-05-15
**Resolution:** Optou-se por **Supabase local via Docker** (`supabase init && supabase start`). Decisão de projeto remoto (deploy) fica pra mais tarde. T9/T10 da week-01-setup usam o local stack.

---

## Lessons Learned

### L-003: `useTransition` deixa `isPending` preso após `router.push` em forms (2026-05-16)

**Context:** OperationForm e ClientForm usavam `useTransition` pra rastrear estado de submit. Padrão era: `startTransition(async () => { const result = await action(...); if (result.ok) router.push(...) })`.
**Problem:** Quando o action retornava OK e a gente chamava `router.push + router.refresh`, `isPending` permanecia `true` indefinidamente — botão ficava "Salvando..." mesmo depois do save ter funcionado e os dados terem sido persistidos. Comportamento inconsistente do `useTransition` no Next 16 + App Router quando o callback da transição dispara navegação.
**Solution:** Trocar `useTransition` pelo `formState.isSubmitting` do react-hook-form. Esse flag é `true` durante o handler async e volta a `false` quando o handler retorna — independente do que o router faça depois. Pro botão Arquivar (não-RHF), state local `isArchiving`. Variável `busy = isSubmitting || isArchiving` cobre os disabled dos inputs. Bug fix em PR #16.
**Prevents:** Forms novos devem seguir o pattern em `.claude/skills/dryos-conventions/SKILL.md` seção "Forms". Não usar `useTransition` pra wrapping de submit que vai navegar depois.

### L-002: Importar projeto Vercel antes do `main` ter código quebra detecção de framework (2026-05-15)

**Context:** Setup do Vercel feito pelo dashboard ANTES do PR #2 ser merged. Naquele momento `main` só tinha docs (CLAUDE.md, PRD, mockup, README), sem `package.json`.
**Problem:** Vercel detectou framework como `null` e salvou no projeto. Mesmo após o merge incluir `package.json` + `src/app/`, framework continuou null → 404 em todos os paths, mesmo com build verde.
**Solution:** Dashboard → Project Settings → Framework Preset → **Next.js** → Save → Redeploy. Aí TTFB caiu pra 65ms e `/` virou 200.
**Prevents:** Em deploys futuros: garantir que `main` já tem o framework no momento do import OU, no dashboard, escolher manualmente o Framework Preset durante o import (não confiar 100% em autodetect).

### L-001: Worktree de Claude Code parte do commit inicial (2026-05-15)

**Context:** Worktree foi criada antes do commit "Setup" entrar em main; arquivos canônicos (CLAUDE.md, SETUP.md, PRD, mockup) ficaram fora do estado inicial.
**Problem:** Primeira investigação reportou repo vazio, gastando turn de descoberta.
**Solution:** Olhar parent repo + `git log --all` revelou commits em main não trazidos pra branch da worktree. `git merge main --no-edit` resolve fast-forward.
**Prevents:** Em próxima worktree, checar `git log --all --oneline` ANTES de assumir que o repo está vazio.

---

## Preferences

**Model Guidance Shown:** never
