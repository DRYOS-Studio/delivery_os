# tasks-views Specification (DRY-290)

## Problem Statement

O `/tasks` só tem lista. Com designer no time, o Rafael pediu modos de
visualização (inspiração Monday/ClickUp). Ordem aprovada: **1) Kanban (esta
entrega)**, 2) anexos em comentários (DRY-291), 3) calendário (DRY-292).
Status "Em revisão" é issue separada (DRY-293) — fora daqui.

Requisito explícito do Rafael: **no Kanban, a data de vencimento em destaque.**

## Goals

- [ ] Seletor **Lista · Kanban · Calendário** no topo do `/tasks`; estado em `?view=lista|kanban|calendario` (default `lista`), trocando só `view` e preservando os outros params.
- [ ] Última escolha lembrada em cookie; sem `view` na URL, o servidor usa a lembrada (primeiro render já no modo certo).
- [ ] Calendário = placeholder "Em breve" (DRY-292).
- [ ] Kanban com 4 colunas pelos status atuais (A fazer · Fazendo · Bloqueada · Concluída) e contagem.
- [ ] Mesmos filtros da lista (responsável com herança de subtarefa, cliente, operação, frente). Abas Abertas/Concluídas/Todas escondidas no Kanban.
- [ ] Concluída = só `completed_at` nos últimos 30 dias, com "ver todas" → lista de concluídas com os mesmos filtros.
- [ ] Teto `TASKS_PAGE_LIMIT` (200) por consulta respeitado. Abertas: quantidades exibidas por coluna sem `+` e aviso global de corte. Concluída: `+` próprio e aviso específico quando cortar.
- [ ] **Selo de prazo dominante no topo do cartão**: dd/mm + "Atrasada há N dia(s)" (crítico), "Vence hoje"/"Vence amanhã" (alerta), "Vence em N dias" (neutro), "Sem prazo" (discreto). Concluída mostra prazo neutro.
- [ ] Coluna ordenada por prazo (mais urgente primeiro, sem prazo por último, desempate `created_at` mais recente).
- [ ] Cartão: título (mesmo link da lista), cliente · operação, responsáveis (`assigneeDisplayName`, marca "externo"), tags. Sem contato.
- [ ] Mover: drag-and-drop HTML5 nativo + select "Mover para…" (teclado/celular). `changeTaskStatusAction`, otimista, reverte com o motivo do servidor. Soltar na mesma coluna não muda nada.
- [ ] UPDATE sem linha retornada é recusa, sem revalidação. Refresh de uma tarefa preserva alterações otimistas das outras ainda pendentes.
- [ ] Selo se adapta à largura sem sair do cartão, mantendo a data destacada, inclusive "Atrasada há 300 dias" com sidebar/padding reais.
- [ ] 375 px: colunas roláveis na horizontal; ≥1024 px: lado a lado.

## Out of Scope

- Migration, RLS, novo status, MCP.
- Calendário de verdade (DRY-292), anexos (DRY-291), "Em revisão" (DRY-293).
- Reordenar cartões dentro da coluna (ordem é derivada do prazo).
- Mudar comportamento da Lista além do seletor.

## Acceptance

- Helpers puros testados (`due-badge`, `tasks-view`) com "hoje" injetável, incluindo virada de mês/ano.
- Testes da action e do componente com RED/GREEN para recusa sem linha, contagens e duas movimentações concorrentes com refresh entre respostas (sucesso/recusa da segunda).
- `listKanbanTasks` exercitada com mock Supabase: requisições/filtros, herança e delegação, tarefa de área, responsável externo, operação arquivada, completed_at/30 dias, limites e erros. Não substitui integração com banco real.
- Capturas completas em 375, 1024 e 1280 px, shell e filtros reais com dados sintéticos; rota pública temporária e `.next/dev` removidos antes dos checks finais.
- `npm test`, `npm run typecheck`, `npm run build` verdes; eslint sem erro novo nos arquivos tocados.
