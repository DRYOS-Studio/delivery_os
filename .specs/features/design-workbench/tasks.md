# Tasks

- [x] T1 RED→GREEN: review aberto em validators/queries/maps/UI/MCP/5 colunas; migration isolada `20261203173000`.
- [x] T2 RED→GREEN: Geral/Design tipado + revisor validado no banco (`20261203173100`), actions criar/editar (form antigo preserva tipo), formulários Frente/área/rápido, selo na lista/Kanban.
- [x] T3 RED→GREEN (href): bancada React `/tasks/[id]` + painel `/tasks?task=` preservando filtros; Geral mantém edição.
- [x] T4 RED→GREEN: referências/checklist/versões atômicas, revisão com motivo/role/versão no DB (`20261203173200`).
- [x] T5 RED→GREEN: arquivos privados 5×5 MiB, assinatura binária, upload em 2 fases, compensação, download autenticado, exclusão segura.
- [x] T6 SQL real em Docker isolado: 84 PASS (inclui suíte de responsáveis externos).
- [x] T7 Gates: test 476 pass/2 skip, typecheck 0, build 0, lint global = baseline (3 erros meetings/new + 3 warnings AreaTaskForm), lint dos tocados sem erro; QA sintético 375/1280.

Pendências declaradas (não implementadas): varredura automática de uploads pendentes órfãos; MCP para editar campos de design/acionar revisão; E2E com Supabase Storage HTTP real; calendário (DRY-292).
