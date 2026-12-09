# Tarefas — fluxo de navegação e gestão

**Última revisão**: 2026-12-03 — Geral/Design, bancada de design, status
"Em revisão" e arquivos privados (DRY-294/DRY-291/DRY-293; migrations
`20261203173000`..`20261203173200`). Antes: responsáveis externos do mesmo cliente
(migration `20261203120000_external_task_assignees`). Anteriormente 2026-09-03 — reconciliado com AD-019 (herança de
visibilidade em `/tasks` + lista inline de subtarefas). Anteriormente
2026-08-21, reconciliado com AD-010 a AD-014 (PRs #97 a #133).
A revisão anterior (2026-05-18, PR #52) descrevia o modelo pré-área: tarefa
como filha obrigatória de Frente, sem responsável múltiplo, sem subtarefa e
sem view cross-Frente. Nada disso vale mais.

Esta nota descreve onde as tarefas vivem na UI, como você chega até elas e
quais ações estão disponíveis em cada ponto.

## Geral ou Design (`task_kind`)

Independente do XOR entrega/área: toda tarefa é **Geral** (padrão; todas as
existentes) ou **Design**. Qualquer pessoa que já pode criar tarefa escolhe o tipo
no formulário da Frente, na criação rápida (`/tasks/new`) e na tarefa de área.
Design exige, no banco (`check_tasks_design`): briefing, texto aprovado, formato,
dimensões, quantidade (1–1000) e revisor. O revisor é um profile admin/member,
não banido, com acesso real àquela tarefa (`design_profile_can_access`); escolher
não concede membership. Opções vêm de `list_design_reviewers` (só id/nome; sem
contatos externos).

Lista e Kanban mostram o selo **Design**; o título abre a **bancada** em painel
sobre o próprio `/tasks` (`?task=<id>`, filtros e scroll preservados). URL direta
e compartilhável: `/tasks/<id>` (Geral nessa URL redireciona para a edição atual).
Bancada: cabeçalho (cliente, operação, status, responsáveis, prazo, revisor),
briefing/copy/referências (links http/https e arquivos)/checklist, entregas
(versão atual + anteriores), revisão, conversa com anexos e atividade recolhida;
no celular vira abas.

### Revisão interna (DRY-293)

`task_status` ganhou `review` ("Em revisão"), aberto, 5ª coluna do Kanban.
Tarefa Geral pode entrar/sair de revisão normalmente. Tarefa Design só pelo fluxo:
`create_design_delivery_version` (nova versão atômica, uma atual, invalida
aprovação e volta para "Em andamento"), `submit_design_review` (exige entrega
atual) e `decide_design_review` (só revisor designado ou admin, motivo
obrigatório, versão exata com lock; conflito = erro 40001). Aprovar conclui;
ajustes voltam para "Em andamento". Trilha em `task_review_events`. UPDATE
direto de cliente autenticado não consegue pôr/tirar Design de revisão, concluir
sem aprovação ou forjar aprovação (`guard_design_workflow`). Aprovação do
cliente e envio externo **não** fazem parte deste fluxo.

### MCP e entregas por link/descrição (DRY-295)

`create_task`, `create_area_task` e `update_task` aceitam os campos Design acima;
`task_kind: geral` é alias só de entrada para `general` (padrão preservado).
Update preserva campos omitidos; null não limpa obrigatório Design; campos
`design_*` em Geral são recusados. Revisor é **profiles.id**, nunca persons.id,
interno com acesso já existente (nenhuma concessão automática).

`register_design_delivery_version` registra link http/https sem espaços (até
2000 caracteres) ou descrição simples não vazia (até 5000); ambos juntos são
permitidos, nota opcional até 2000. Usa o mesmo histórico `task_delivery_versions`
dos uploads, lock da tarefa, autor autenticado e invalidação atômica da aprovação,
e **envia a tarefa para `review` (Em revisão)** na mesma RPC — equivalente a
registrar + `submit_design_review`. A bancada permite o mesmo fluxo por link
(link obrigatório na UI; descrição opcional) sem upload de arquivo. Upload por
arquivo continua em duas etapas na bancada: nova versão e depois “Enviar para
revisão”. Não há ferramenta MCP de aprovação/ajustes: só revisor/admin decide na
bancada. `change_task_status` com review chama `submit_design_review` quando já
há versão atual; done em Design é recusado com orientação para a bancada.

`get_task`/`list_tasks` devolvem `current_delivery_version` e `review` com estados
not_submitted, pending, in_review, approved ou changes_requested (definidos em
`docs/mcp-tools.md`). Geral recebe resumos null; falha ao ler revisão é erro.
Leitura em lote com RLS do usuário, membro alocado apenas; parceiro sem acesso.
Depende da migration nova `20261203204500_mcp_design_delivery_versions.sql`,
posterior a `20261203173200`; candidata local, **não aplicada em produção**.

### Arquivos privados (DRY-291)

Bucket privado `task-comment-files` (não é o bucket `attachments` da operação).
Até 5 arquivos por comentário e 5 MiB (5.242.880 bytes) por arquivo; PNG, JPG,
WebP, GIF, PDF e ZIP. SVG é recusado. Upload em duas fases: o servidor registra
metadados pendentes (`task_files`, caminho `<task_id>/<file_id>`), o navegador
envia direto ao bucket (policy aceita só o caminho registrado pelo próprio
usuário) e o servidor baixa o objeto, confere tamanho + assinatura binária e
chama `finalize_task_file`. Falha em qualquer passo remove objeto e metadado;
comentário cujo anexo falhou é desfeito. Limite declarado: a assinatura confere o
cabeçalho do arquivo, não é antivírus; o banco confere dono, escopo, existência do
objeto e coerência de tipo/tamanho. Download só por `/api/tasks/<tid>/files/<fid>`
com sessão (sem URL pública/assinada), sempre como anexo, `nosniff`, `no-store`.
Leitura exige `can_see_task`; escrever comentário/arquivo exige `can_write_task`
(mesma regra de escrita da tarefa — leitura por área concedida não basta). Apagar
comentário remove os arquivos antes (FK RESTRICT impede o contrário); só autor ou
admin. Portal do parceiro, relatório público e cliente não veem nada disso.

## Os dois tipos de tarefa (XOR)

`tasks` é uma tabela com duas famílias mutuamente exclusivas — invariante 15 do
`CLAUDE.md`, enforced no banco pelo `CHECK check_tasks_area_xor_frente`:

| | Tarefa de **entrega** | Tarefa de **área** |
|---|---|---|
| `frente_id` | obrigatório | `NULL` |
| `area_id` | `NULL` | obrigatório (FK → `areas`, write-once via trigger) |
| `operation_id` | sempre presente (backfill da Frente) | sempre presente |
| Vive em | detalhe da Frente | aba "Área / Interno" da Operação |
| Quem vê | quem lê a Operação (membro real **ou** área com concessão) | admin + quem é da área **com concessão** daquela operação |
| Aparece no `/public` | sim, como "próximos movimentos" | **nunca** |

`operation_id` é `NOT NULL` nas duas — tarefa órfã de Operação não existe.
Tarefa órfã de *Frente* existe e é normal: é a tarefa de área.

## Tarefa de entrega

### Onde vive

```
/operations/[id]/frentes/[fid]        ← lista completa (TasksSection)
/tasks                                ← view cross-Frente (TasksList)
```

O caminho padrão pela Operação: `/operations` → clique na Operação → section
**Frentes** → clique no nome da Frente (oak) ou em **Abrir →**.

Cada linha de Frente exibe uma Pill com contagem de tarefas não-concluídas de
top-level (subtarefa não conta) — `sage` quando há alguma, `neutral` quando é 0.

> **Editar Frente** não fica na linha. A ação vive dentro do detail page, no
> `FrenteMetaCard` ("Editar Frente →"). Clicar abre; editar é ação interna.

### Ações na `TasksSection`

- **Filtrar** por status via tabs (`Abertas`, `Concluídas`, `Todas`) no search
  param `?filter=open|done|all`. Padrão `open`.
- **Criar** em `/operations/[id]/frentes/[fid]/tasks/new`.
- **Criar subtarefa** pelo atalho "+ subtarefa" na linha, que abre o form de
  criação com `?parent=<taskId>`.
- **Editar** clicando no título → `.../tasks/[tid]/edit`.
- **Ciclar status** pelo botão à esquerda do título: `todo` → `doing` → `done`
  → `todo`. O status `blocked` só entra pelo form de edição; o botão de ciclo
  o ignora.
- **Excluir** pelo ícone de lixeira. Só admin vê o botão
  (`TaskListItem.tsx:158`), e `deleteTaskAction` abre com `requireAdminAction()`
  — defense-in-depth, não só UI.

### View cross-Frente `/tasks`

Item de nav "Tasks" com badge das minhas tarefas abertas. Agrega tarefas de
todas as Frentes e Operações **não arquivadas**, com dropdown de responsável:

- **sem param** → minhas tarefas, resolvidas por `profiles.person_id`
  (AD-010). Se o vínculo for `NULL`, cai pra "Todos" — sem empty-state cego.
- **`?assignee=<personId>`** → daquela pessoa **ou herdada dela** — subtarefa
  sem responsável próprio aparece se a tarefa-pai é de `personId` (AD-019;
  antes disso, filtrava só quem estava literalmente entre os responsáveis,
  e subtarefa sem responsável sumia mesmo com pai da pessoa filtrada).
  Subtarefa com responsável PRÓPRIO diferente não herda.
- **`?assignee=all`** → tudo que a RLS deixa ver, sem herança (não precisa —
  já mostra tudo).

Combina com `?filter=open|done|all` e filtros de escopo combináveis (AND) na
URL: `client_id`, `operation_id`, `frente_id` (cascata Cliente → Operação →
Frente; opções respeitam RLS/alocação; parse tolerante de UUID inválido;
"Limpar filtros" zera os três). Criar direto daqui em `/tasks/new`
(`TaskQuickCreateForm`, cascade Operação → Frente; Quick Win e incidente SLA
ficam fora — dependem da Operação e moram no form por Frente).

⚠️ `listTasks` continua sem filtrar `area_id` — `/tasks` mistura entrega e
área de propósito (é a visão agregada). `parent_task_id` **é** usado agora
(AD-019) — só não como filtro de exclusão, como caminho de INCLUSÃO sob
filtro de responsável (herança descrita acima).

O teto é `TASKS_PAGE_LIMIT` (200, em `queries/tasks.ts`, só em `listTasks`).
Quando o total de `countTasks` passa do que veio, o `TasksList` mostra
"Mostrando 200 de N". Não há paginação por página ainda — o corte é um teto
só. `countTasks` (AD-019) tem **dois caminhos**, não um: em "Todos" (sem
`assigneePersonId`) continua com os 3 `count:'exact', head:true` originais
em paralelo, sem herança e sem materializar linha nenhuma — regressão de
performance evitada aqui (uma v1 deste fix trocava os dois pelo mesmo fetch
completo, achado do `/code-review`). Com responsável, aí sim busca linhas de
verdade e particiona open/done/all em JS via `isOpenStatus`, porque o
Postgres não sabe aplicar sozinho o filtro de "subtarefa sem responsável" —
esse é o único caminho que precisa da herança, e é o mesmo mecanismo de
`listTasks` (`resolveInheritanceFilter` compartilhada), pra não divergir.

#### Modos de visualização (DRY-290)

Seletor **Lista · Kanban · Calendário** no topo, em `?view=lista|kanban|calendario`
(default `lista`). Trocar de modo só mexe em `view` — os outros params ficam.
A última escolha vai para o cookie `dryos_tasks_view` (gravado no clique, lido
no servidor): sem `view` na URL, a página abre no modo lembrado. Calendário é
placeholder "Em breve" (DRY-292).

**Kanban** — 5 colunas pelos status (A fazer · Fazendo · Bloqueada ·
Em revisão · Concluída), mesmos filtros de responsável (com herança) e escopo; as abas
Abertas/Concluídas/Todas somem nesse modo. Dados de `listKanbanTasks`: duas
consultas (abertas; concluídas com `completed_at` nos últimos 30 dias, corte
00:00 de São Paulo), cada uma com teto `TASKS_PAGE_LIMIT`. As três colunas
abertas compartilham o teto: mostram a quantidade exibida em cada uma, sem
`+`, e o corte aparece em um aviso global. Concluída tem corte independente:
mostra `+` na quantidade exibida e aviso específico quando corta. A coluna Concluída tem
"ver todas" → `?view=lista&filter=done` com os mesmos filtros.

Cada cartão abre com o **selo de prazo** (`src/lib/tasks/due-badge.ts`, "hoje"
calculado no servidor no fuso de São Paulo): dd/mm + "Atrasada há N dia(s)"
(crítico), "Vence hoje"/"Vence amanhã" (alerta), "Vence em N dias" (neutro),
"Sem prazo" (discreto); concluída mostra o prazo neutro. Coluna ordenada por
prazo (sem prazo por último, desempate `created_at` mais recente). Mover:
arrastar e soltar (HTML5 nativo) ou o select "Mover para…" do cartão; usa
`changeTaskStatusAction` com atualização otimista que volta o cartão e mostra
o motivo do servidor se a mudança for recusada. Uma mudança só é confirmada
se o UPDATE retorna uma linha; zero linhas não é sucesso, mesmo sem erro do
banco. Atualizar os dados após mover uma tarefa não apaga a movimentação
otimista de outra tarefa ainda pendente. O selo quebra linha quando preciso,
mantendo a data destacada mesmo em cartões estreitos.

A ordenação inteira mora no banco: com teto, reordenar em JS depois do fetch
reordenaria só a fatia trazida. Na aba **Todas**, `completed_at` entra como
chave primária (nulos primeiro), o que coloca aberta antes de concluída — o
trigger `manage_task_completed_at` garante que ele é `NULL` exatamente
enquanto a tarefa não é `done`. Efeito colateral aceito: nessa aba, tarefa
concluída ordena por **data de conclusão**, não por prazo.

## Tarefa de área

Back-office que não é de conhecimento total da Operação (CS, financeiro,
jurídico). Vive na aba **"Área / Interno"** de `/operations/[id]`:

```
/operations/[id]/areas/new            ← criar
/operations/[id]/areas/[tid]/edit     ← editar
```

A aba só aparece pra quem tem acesso de área — existe tarefa de área visível
**ou** o usuário pode criar uma (`showAreaTab = areaTasksCount > 0 ||
canCreateAreaTask`, `page.tsx:247`). Quem não é da área nem sabe que a aba
existe.

Escopo **não é global** (AD-014 sucede AD-013): a área só alcança as operações
concedidas via `area_clients` / `area_operations`. Membro de área cria e edita
as próprias tarefas de área (`is_area_granted`); **apagar é admin-only**.
Área arquivada não alcança operação nenhuma.

## Subtarefas

Hierarquia pai → filha de **um nível só** (AD-012):

- `tasks.parent_task_id` self-FK `ON DELETE CASCADE`.
- Trigger `enforce_task_parent` barra 2 níveis, exige **mesma Frente** e impede
  que um pai-com-filhas vire filha.
- `CHECK check_tasks_not_self_parent` barra self-parent.
- **Sem rollup de status** — pai e filhas são independentes.
- Tela da Frente mostra "m/n subtarefas" no pai; a tela de edição do pai
  (`.../tasks/[tid]/edit`) lista as subtarefas inline (AD-019) — antes só
  mostrava o form da própria task, subtarefas só apareciam na Frente.
- Deletar o pai apaga as filhas (CASCADE, perda controlada e deliberada).
- Só tarefa de entrega tem subtarefa (o trigger exige Frente).

Se um dia precisar de dependência real ("A bloqueia B"), é feature nova — não
estender este modelo.

## Responsáveis

N:N via junção `task_assignees(task_id, person_id)`, **todos iguais** — não
existe "responsável principal" (AD-011). A coluna `assignee_person_id` foi
dropada; a junção é fonte única. Pode ser responsável uma pessoa **interna**
visível ou uma pessoa **externa do mesmo cliente da operação**
(`persons.client_id = operations.client_id` via `tasks.operation_id`; não existe
outra camada de organização). Externo de outro cliente é recusado no banco
(policy `task_assignees_scoped_insert` + trigger `validate_task_assignee`, vale
até para admin) com a mensagem "Responsável inválido: … mesmo cliente da
operação". Ser responsável não dá login nem acesso ao app; contatos continuam
admin-only em `person_external_contacts` e parceiro continua só em `/parceiro`.

App (`createTaskAction`, `createAreaTaskAction`, `updateTaskAction`) e MCP
(`create_task`, `create_area_task`, `update_task`) substituem os responsáveis
pela RPC `replace_task_assignees(p_task_id, p_person_ids)` (migration
`20261203120000`): SECURITY INVOKER (RLS do chamador), valida antes de apagar e
roda numa transação — falha não remove os responsáveis atuais. Lista vazia
limpa. O MCP devolve o motivo do banco em vez de "Erro.".

Nos forms é seleção múltipla com internos + externos do cliente da operação
(`listTaskAssigneeOptions`, só `id/name/kind/client_id`); externo aparece como
"Nome (externo)" nos forms, em `/tasks`, na lista da Frente e no hub do
cliente; na aba de área vira Pill "externo". Em `/tasks/new` os externos são
filtrados pela Operação escolhida. Em `/tasks` os nomes vêm concatenados.

## Datas e conclusão

- `start_date` e `due_date` são ambos nullable, com
  `CHECK check_tasks_start_before_due` (`start_date <= due_date` quando os dois
  estão preenchidos).
- Status `done` → `completed_at = now()` pelo trigger
  `manage_task_completed_at`. Voltar pra `todo`/`doing`/`blocked` limpa o campo
  (mesmo trigger).
- Título concluído recebe `line-through` na lista.

## Contagens — atenção, as duas não batem

| Superfície | O que conta | Origem |
|---|---|---|
| Pill na linha da Frente (`/operations/[id]`) | só top-level (`parent_task_id` null), aberta | `queries/operations.ts:309` |
| Header do detalhe da Frente | só top-level (`parentTaskId` null) | `frentes/[fid]/page.tsx:52` |
| Badge do nav "Tasks" | minhas abertas, **sem** herança de subtarefa | `countMyOpenTasks` |
| Subtítulo/badges de `/tasks` | minhas abertas, **com** herança de subtarefa (AD-019) | `countTasks` |
| Card "Tarefas abertas" (`/admin/dashboard`) | abertas nas Frentes não-arquivadas, admin-only | `countAllOpenTasks` |

As duas primeiras usam a mesma regra: **subtarefa não conta**. Até a issue
#136 divergiam — a lista somava subtarefa e o header não, então a mesma Frente
mostrava "5 tarefas" numa tela e "3 abertas" na outra.

⚠️ **Nova divergência aceita (AD-019, débito registrado, não é bug):**
`countMyOpenTasks` (badge do nav) continua no join estrito
`task_assignees!inner`, sem herança — só `countTasks`/`listTasks` (a própria
tela `/tasks`) herdam subtarefa órfã do pai. Uma subtarefa herdada conta pro
subtítulo de `/tasks` mas não pro badge do nav, na mesma sessão. Escopo
fora declarado no spec da feature; se incomodar na prática, é a próxima
mudança em `/tasks`, não um bug desta.

**"Aberta" tem uma fonte única.** Não existe mais `!== "done"` espalhado: todas
as superfícies derivam de `TASK_STATUS_OPEN`, um `Record<TaskStatus, boolean>`
em `queries/tasks.ts` que classifica cada status do enum. Dele saem as duas
formas de consumo:

- `OPEN_STATUSES` — array pros filtros `.in("status", …)` das queries
  (`listTasks` com `?filter=open`, `countMyOpenTasks`, `countAllOpenTasks`,
  e `countTasks` no branch "Todos" — esse continua no banco).
- `isOpenStatus(status)` — predicado pros filtros em JS
  (`frentes/[fid]/page.tsx`, `queries/operations.ts`, e `countTasks` (AD-019)
  no branch **com responsável** — aí sim precisa particionar open/done/all em
  JS, sobre linhas já filtradas por herança, porque o banco não sabe aplicar
  esse filtro sozinho).

O guard é o próprio `tsc`: `Record<TaskStatus, boolean>` é exaustivo, então o
próximo `ALTER TYPE task_status ADD VALUE` **quebra o build** até alguém
classificar o status novo. Fail-closed por construção — status não classificado
não vira "aberto" por acidente.

## Onde a tarefa aparece — e onde não

> **Operação arquivada tira a tarefa de todas as superfícies de contagem.** Quatro
> call-sites aplicam `operations!fk_tasks_operation_id!inner` +
> `.is("operation.archived_at", null)`: o KPI "tarefas abertas" do painel
> (`dashboard.ts`), a lista `/tasks` (`listTasks`), os badges de `/tasks`
> (`countTasks` — não é paginação de página, é o teto de linhas + os 3
> contadores Abertas/Concluídas/Todas do toolbar) e o **badge do nav**
> (`countMyOpenTasks`). O join é pela **Operação**, nunca pela Frente:
> `tasks.operation_id` é `NOT NULL` e cobre tarefa de área (`frente_id` nulo), que um
> join por Frente derrubaria da tela sem erro. E o `!inner` é obrigatório — sem ele o
> supabase-js descarta o filtro em silêncio e nada muda. Ver AD-018.

- **`/public/[token]`** — tarefa de **entrega** aparece na seção "Próximos
  movimentos" do relatório do cliente. `fetchUpcomingTasks` filtra
  `.is("area_id", null)` (`public-report.ts:91`) e escopa a operação
  server-side antes do `limit(20)`. Tarefa de área **nunca** vaza.
- **`/clients/[id]`** — não exibe tarefas.
- **Home (`/`)** — sem widget de tarefas.
- **`/operations/[id]`** — só o agregado na Pill da Frente, mais a aba
  "Área / Interno" pra quem tem acesso de área.

## Permissões, resumido

| Ação | Quem |
|---|---|
| Ler tarefa de entrega | quem lê a Operação (`can_read_operation`) |
| Criar/editar tarefa de entrega | quem escreve na Operação (`can_see_operation`) |
| Ler tarefa de área | admin + área com concessão da operação |
| Criar/editar tarefa de área | admin + membro da área concedida (`is_area_granted`) |
| Excluir qualquer tarefa | **admin only** (`requireAdminAction`) |

## Referências

- Schema: [DATABASE_SCHEMA.md](../DATABASE_SCHEMA.md) (seção `tasks`, `task_assignees`)
- Invariante 15: `CLAUDE.md`
- Decisões: AD-010 (vínculo user→pessoa), AD-011 (multi-responsável),
  AD-012 (subtarefa), AD-013 e AD-014 (tarefa de área), AD-019 (herança de
  visibilidade + lista inline de subtarefas) em `.specs/project/STATE.md`
- Specs: `.specs/features/tasks/`, `.specs/features/areas-as-access-groups/`,
  `.specs/features/tasks-subtask-visibility/`
