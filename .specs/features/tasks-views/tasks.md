# Tasks — Modos de visualização (DRY-290)

T1. **Helpers puros (TDD)** — `src/lib/tasks/due-badge.ts`, `src/lib/tasks/tasks-view.ts`
   - RED primeiro: `due-badge.test.ts` (atrasada/hoje/amanhã/futuro/sem prazo/concluída/virada de mês e ano/ordem/fuso SP) e `tasks-view.test.ts` (parse/resolve, href preservando params, "ver todas", corte de 30 dias, agrupamento, mensagem de erro, href de edição).
   - Verify: `npx vitest run src/lib/tasks/`.

T2. **Query `listKanbanTasks`** — `src/lib/db/queries/tasks.ts`
   - Duas consultas com teto +1, mesmos filtros/herança de `listTasks`.
   - Verify: `src/lib/db/queries/tasks-kanban.test.ts` exercita o código da query com mock Supabase e asserções das requisições; `npm run typecheck`. Não é integração com banco real.

T3. **UI** — `TasksViewSwitcher`, `TasksKanban`, `TasksToolbar.showStatusTabs`, `MyTaskListItem` usando `taskEditHref`, `tasks/page.tsx` resolvendo modo (URL → cookie → lista) e placeholder do Calendário.
   - Verify: `npm run typecheck`; eslint nos arquivos tocados; `npm run build`.

T4. **Validação**
   - `npm test`, `npm run typecheck`, `npm run build`; eslint touched. QA visual em 375, 1024 e 1280 px dentro do shell real, com sidebar/padding e dados sintéticos. Logs/capturas: `kanban-logs/review-r1/`; revisão final independente da Amora.

T5. **Correções da revisão R1 (somente local)**
   - Action exige linha retornada pelo UPDATE; testes RED/GREEN para zero linhas e sucesso com linha.
   - Contagens abertas sem `+`; aviso global. Concluída tem `+` e aviso próprios.
   - Refresh preserva overrides dos IDs pendentes; teste com duas tarefas e resposta de sucesso/recusa após refresh intermediário.
   - Selo adaptável com data destacada, sem overflow com "Atrasada há 300 dias". Rota temporária removida antes dos checks finais.
