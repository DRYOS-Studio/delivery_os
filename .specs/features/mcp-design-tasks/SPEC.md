# MCP Design — DRY-295 — Specify / Design / Tasks

## Specify
Pedido de Rafael: criar/editar tarefa Geral ou Design com contrato de briefing, texto aprovado, formato, dimensões, quantidade e revisor interno com acesso existente. Ler versão atual e estado de revisão. Registrar versão por link ou descrição, invalidando aprovação anterior. Não expor decisão de revisão pelo MCP. Parceiros sem acesso; membros somente operações alocadas. Sem banco remoto, commit, push ou PR pelo executor.

`tlc-spec-driven` não disponível nas skills locais nem no catálogo deste executor; fases documentadas aqui conforme autorização explícita. Base: 317fde3954f8ab589842e016a1f7b8924649fd28. Revisão independente posterior pela Amora.

## Design
Estender `task_delivery_versions`, sem segundo histórico. Payload: arquivo XOR (link e/ou descrição). URL http/https sem espaços, descrição de 1 a 5000 caracteres, nota até 2000. RPC transacional com lock da tarefa, identidade auth.uid(), validação de escrita e perfil interno; nenhuma ampliação de acesso. RPC de arquivo existente preservada. Binding MCP publica os campos; alias de entrada `geral` normalizado explicitamente para `general`. Updates preservam omitidos e recusam null em campo obrigatório Design e design_* em Geral. Banco valida revisor autoritativamente.

Leitura em lote por IDs das tarefas retornadas; versão atual e último evento para essa versão, sem URLs assinadas. Estados: not_submitted (sem versão), pending (versão sem decisão), in_review, approved, changes_requested. Falhas de leitura não viram null. Bancada mostra link/descrição atuais e históricos; upload existente permanece.

## Tasks / validação
- [x] RED→GREEN criar/editar via binding/dispatch, erros de revisor, Geral sem mudança e escrita zero linhas.
- [x] RED→GREEN RPC link/descrição, ACL, invalidação, histórico, concorrência e reaplicação com dados.
- [x] RED→GREEN leitura get/list consistente e bancada renderizada.
- [x] Atualizar docs vivas e tipos locais sem geração remota.
- [x] npm test, typecheck, lint comparado ao baseline, build e SQL PostgreSQL 17 isolado.
- [x] Handoff com logs enfileirado e relido no bot-chat:default em 03/12/2026 18:07:56 -03; recibo d85f81180dfb43f28397e4dee727ddf9.
- [ ] Amora faz revisão independente e PR sem merge (autoria infra-dryos); fora da execução local.

## Resultado local V1 (histórico, anterior à revisão)
506 testes passaram, 2 skips preexistentes; typecheck/build exit0; lint exit1 com os mesmos 3 erros e 3 warnings do baseline, sem correção fora do escopo. PostgreSQL17 isolado: 121 linhas PASS, concorrência, ACL, estados, upload existente e reaplicação com histórico integral preservado; container próprio removido e ausência verificada. Logs RED/GREEN e gates finais em `/root/.hermes/cache/scratch/mcp-design-logs/`. Nada aplicado em produção, nenhum commit/push/PR.

A criação Design já era publicada pelo binding na base exata (GREEN imediato); as falhas novas observadas foram alias, edição parcial/null, zero linhas, RPCs de versão/resumo ausentes, renderização do material e status formal. Idempotência mantém cache genérico existente, sem promessa exactly-once em falha pós-gravação ou concorrência da mesma chave. Links externos são referências mutáveis; os bytes remotos não são congelados nem baixados.

## Resultado V2 — revisão independente encerrada (03/12/2026)

- Corrigidos os dois achados V1: conversão Geral concluída/em revisão → Design exige estado inicial válido (MCP e banco); GET/LIST montam tarefa, versão e revisão do mesmo snapshot SQL, com whitelist e validação de escopo.
- Amora reexecutou: **522 testes passaram, 2 skips preexistentes**, typecheck e build exit 0, lint dos TS alterados exit 0. Lint global continua com os mesmos 3 erros/3 avisos preexistentes.
- PostgreSQL/PostgREST isolados: concorrência, ACL, invalidação de aprovação, histórico, reaplicação, PATCH REST real com recusa e leitura de volta; containers removidos com verificação. Contagens de linhas PASS incluem checagens auxiliares e não representam casos únicos.
- Conferência read-only externa ensaiada: 10/10 verdadeiros.
- Revisor independente aprovou a V2 sem bloqueios, reproduziu os dois achados corrigidos e executou **42 testes focados** e a suíte SQL/REST. Evidências em `mcp-design-logs/amora-v2-*.log`, `fix-*.log`, revisão `deleg_c151c22e`.
- Próxima etapa com a Amora: commit como infra-dryos e PR aberto, sem merge/aplicação remota.

## Deploy
Depende das migrations 20261203120000 e 20261203173000..20261203173200. Nova migration precisa ser aplicada antes de implantar este código, com enum review já commitado. Nenhuma migration aplicada em produção pelo executor.
