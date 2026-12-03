# tasks-views Design (DRY-290)

## D1. Estado do modo: URL + cookie

- `?view=` é a fonte. `resolveTasksView(url, cookie)`: URL válida vence; senão cookie `dryos_tasks_view`; senão `lista`.
- O cookie é gravado no clique do seletor (`document.cookie`, `path=/tasks`, 1 ano). Lido no servidor via `cookies()` — sem `localStorage`, sem flash de modo errado no SSR.
- Trocar de modo só mexe em `view` (`tasksViewHref`); `filter`, `assignee`, `client_id`, `operation_id`, `frente_id` ficam. "Lista" vai explícita na URL para não depender do cookie.

## D2. Dados do Kanban: `listKanbanTasks(assignee, scope, doneSinceIso)`

- Reaproveita os helpers privados de `listTasks` (`crossFrenteSelect`, `applyTaskListScope`, `resolveInheritanceFilter`, `filterInheritedRows`, `mapCrossFrenteRow`) — mesmos filtros, mesma herança de subtarefa, Operação arquivada some.
- **Duas consultas** (abertas; concluídas com `completed_at >= doneSinceIso`) em vez de um `.or()` de status: com filtro de responsável já existe um `.or()` de herança, e combinar dois `.or()` no PostgREST é frágil.
- Cada consulta tem teto `TASKS_PAGE_LIMIT` (200) e pede `+1` linha só para saber se cortou. O teto das abertas é compartilhado pelas três colunas: cada uma mostra somente a quantidade exibida, sem `+` (inclusive zero); o corte gera um aviso global. Só Concluída tem corte próprio, `+` na quantidade exibida e aviso específico com "ver todas". Mesma ressalva da lista: `filterInheritedRows` roda depois do `.limit()`; o aviso indica corte da consulta, não o total elegível por coluna.
- `doneSinceIso = kanbanDoneSinceIso(today)` = 00:00 de São Paulo (−03:00 fixo) de 30 dias atrás.
- A Lista não chama `listKanbanTasks` e o Kanban não chama `listTasks` (consulta só do modo ativo). `countTasks` continua alimentando o subtítulo.

## D3. Prazo em destaque: `src/lib/tasks/due-badge.ts`

- `dueBadge(dueDate, status, today)` puro → `{ tone, label, dateLabel, daysUntil }`. Conta em dias de calendário (`Date.UTC` por componentes), nunca `new Date("AAAA-MM-DD")`.
- `today` vem do servidor: `calendarDateInTimeZone(new Date(), "America/Sao_Paulo")` e desce como prop → mesmo valor no SSR e na hidratação, e certo mesmo com servidor em UTC.
- Tons: `critical`/`warning`/`neutral` usam os tokens das Pills do DS (`bg-critical-bg text-critical` etc.); `muted` = tracejado discreto. Sem variante nova de Pill: o selo é maior (`text-xs`, semibold, ícone Lucide) e o cartão ganha borda esquerda crítica/alerta.
- `compareByDueUrgency`: prazo asc, sem prazo por último, desempate `createdAt` desc (mesma regra da lista).

## D4. Mover de coluna

- Client component `TasksKanban` com `overrides` otimistas por id; dado novo do servidor (`router.refresh`) reconcilia os overrides: preserva os IDs ainda pendentes e descarta só os já resolvidos (ajuste de estado no render, sem `useEffect`). Assim, o refresh de A não reverte visualmente B enquanto B aguarda resposta. Sucesso de B refresca a base; falha reverte B com mensagem.
- `changeTaskStatusAction` só confirma sucesso com uma linha do UPDATE (`select('id').maybeSingle()`); zero linhas, mesmo sem erro do banco, retorna recusa clara e não revalida. Nenhuma alteração em RLS ou no contrato de transições, inclusive saída de Bloqueada pelo menu.
- DnD HTML5 nativo: a coluna só aceita `dragover` quando o status de origem é diferente; soltar na mesma coluna é ignorado.
- Select "Mover para…" em todo cartão (lista só os outros status) — caminho de teclado/celular/leitor de tela.
- Falha: reverte o cartão e mostra `kanbanMoveErrorMessage` (título, coluna destino, motivo do servidor sem o prefixo técnico de `dbErr`) em `role="alert"`.

## D5. Layout

- Colunas em `flex` com `overflow-x-auto` + `snap-x` e largura `min(85vw, 20rem)` abaixo de `lg`; em `lg+` `flex-1` lado a lado.
- No Kanban o `TasksToolbar` recebe `showStatusTabs={false}` (abas escondidas; responsável/cliente/operação/frente ficam).
- Selo com `max-w-full`, `min-w-0` e wrap: ícone/data formam um bloco não quebrável, data em negrito; mensagem pode ir à linha seguinte. Cartão, coluna, lista e select permitem encolher. Validar "Atrasada há 300 dias" em 375, 1024 e 1280 px dentro do `MobileShell` real (sidebar de 220 px e padding p-4/md:p-7).
