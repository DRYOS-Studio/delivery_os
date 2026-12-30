# MCP DeliveryOS — matriz de paridade UI (v0.5)

Servidor: `POST /api/mcp` v0.5.0. Paridade com **Server Actions** existentes; RLS obrigatório.

## `tools/list` — inputSchema

Os `inputSchema` das ferramentas de escrita/admin com binding em `src/lib/mcp/tool-args/bindings.ts` são gerados via `mcpInputSchemaFromZod()` (Zod → JSON Schema, mesmos parsers dos handlers). O catálogo publicado no conector só muda após **deploy** do app e refresh do cliente MCP — não confundir com o código já em `main`.

Contratos: `create_client_contract` / `update_client_contract` expõem `status` (`rascunho` | `vigente` | `encerrada`), valores financeiros e datas — não só `client_id` + `label`. Assinatura ZapSign (admin): `get_contract_signature_status` — status e signatários **sem** links; envio só pela UI.

## Tarefas Geral/Design — DRY-295 (candidata local, não implantada)

`create_task` (Frente), `create_area_task` (Operação + área) e `update_task`
publicam `task_kind`: `general` (padrão), `geral` (alias explícito de entrada,
persistido como `general`) ou `design`. Não há renomeação de identificadores.
Design exige `design_briefing`, `design_copy` (texto aprovado), `design_format`,
`design_dimensions` (textos 1–5000), `design_quantity` (inteiro 1–1000) e
`design_reviewer_id`. Este último é **profiles.id**, não persons.id: precisa ser
interno, não banido e já ter acesso real à tarefa. Selecionar revisor não concede
membership. O banco é autoritativo e a recusa retorna seu motivo.

Update é parcial: omitido preserva, null explícito não pode limpar obrigatório
Design. Enviar `design_*` em Geral é recusado, inclusive null. Conversão explícita
Design → Geral limpa os campos Design; banco recusa conversão se já há versões.
Tarefas Gerais e seus campos legados mantêm o comportamento anterior. Ao converter
Geral em Design, status herdado `review`/`done` é recusado: informe explicitamente
um status inicial `todo` ou `doing`. O banco também impede a conversão direta
mantendo revisão/conclusão, mesmo sem mudança de status; os demais bloqueios do
fluxo formal e de aprovação permanecem.

`get_task` / `list_tasks` mantêm os campos existentes e incluem os campos Design,
`design_approved_version_id/by/at`, `current_delivery_version` e `review`.
Versão atual contém `id`, `version_no`, `file_id` nullable, `delivery_url`,
`delivery_description`, `note`, `created_by` (profile), `created_at`; nunca URL
assinada ou conteúdo do arquivo. `review.state`: `not_submitted` (sem entrega),
`pending` (entrega sem decisão atual), `in_review`, `approved` (aprovação da versão
atual) ou `changes_requested` (última decisão dessa versão). Geral retorna os dois
resumos como null. Uma RPC SECURITY INVOKER consulta até 50 tarefas em lote,
com uma versão e um último evento por tarefa, sem N+1/histórico ilimitado.
Erro de leitura não é convertido em resumo vazio. Para linhas Design, todos os
campos da tarefa expostos acima vêm do mesmo snapshot SQL da versão/revisão
(`task_snapshot` interno, validado e não exposto como campo adicional). A RPC
usa uma lista explícita das colunas já públicas, sem incluir colunas futuras.
Snapshot ausente/inválido, tarefa removida/inacessível ou mudança de operação,
frente ou área entre as duas leituras recusa a resposta e orienta consultar
novamente. Os objetos aninhados de operação e responsáveis permanecem da primeira
leitura: não há promessa de snapshot global dessas relações nem da paginação.

Nova ferramenta **`register_design_delivery_version`** (`write`, idempotência
genérica): `task_id`, `delivery_url` (http/https sem espaços, até 2000) **ou**
`delivery_description` (texto simples não vazio, até 5000); ambos juntos são
permitidos. `note` opcional até 2000; `idempotency_key` opcional 8–200 (reutilize
em retry da mesma chamada). Não aceita autor fornecido pelo agente: usa auth.uid().
Retorna `version_id`. A transação trava a tarefa, incrementa a sequência,
preserva histórico, deixa uma versão atual, apaga aprovação anterior e coloca a
tarefa em **Em revisão** (`status=review`, evento `submitted`). Respeita
exatamente o acesso de escrita existente.
O cache genérico evita retries sequenciais bem-sucedidos; não promete exatamente
uma execução se a resposta/cache falhar ou em chamadas simultâneas com mesma chave.

`change_task_status` com review em Design usa `submit_design_review` (exige versão
atual). `update_task` instrui usar essa ferramenta para enviar à revisão.
Nenhuma delas conclui Design via status done. **Não existe ferramenta MCP para
aprovar ou pedir ajustes**: decisão continua na bancada, revisor designado/admin.
A bancada mostra link e descrição da versão atual e das anteriores; upload e
download privados existentes permanecem. Links não são baixados pelo servidor.
Parceiro não usa MCP; membro continua limitado à operação alocada e área concedida.

**Deploy obrigatório:** aplicar `20261203204500_mcp_design_delivery_versions.sql`
e, para auto-envio à revisão por link/MCP, `20261209160000_design_delivery_link_submit_review.sql`
(após `20261203204500`). Tipos
atualizados localmente a partir do SQL, sem geração remota. Validar novamente
o schema `tools/list` após deploy e refresh do conector.

## Escopos

| Scope | Efeito |
|---|---|
| `read` | Ferramentas `access: read` |
| `write` | read + write |
| `admin` | write + ferramentas `access: admin` (checagem `profiles.role`) |

## Matriz Server Action → ferramenta MCP

| Server Action | Ferramenta(s) MCP | Notas |
|---|---|---|
| `createClientAction` | `create_client` | admin |
| `updateClientAction` | `update_client` | admin |
| `archiveClientAction` / `restoreClientAction` | `archive_client` / `restore_client` | confirm / admin |
| `createClientContractAction` (com arquivo) | `upload_client_contract`, `begin_client_contract_upload` + `finalize_client_contract_upload` | UI exige file; MCP também |
| *(aceite sem PDF)* | **`create_client_contract`** | Metadados só; migration `20261107060000` |
| `deleteClientContractAction` | — | **Excluído** (delete destrutivo) |
| `createOperationAction` | `create_operation` | admin |
| `updateOperationAction` | `update_operation` | admin |
| `archiveOperationAction` | `archive_operation` | admin + confirm |
| `add/removeOperationMemberAction` | `add_operation_member` / `remove_operation_member` | admin |
| `create/update/archiveFrenteAction` | `create/update/archive_frente` | archive write+confirm |
| `createAllocationAction` | `create_allocation` | |
| `updateAllocationAction` | `update_allocation` | |
| `deleteAllocationAction` | **`end_allocation`** | MCP: `end_date` (sem DELETE) |
| `create/updateQuickWinAction` | `create_quick_win` / `get_quick_win` / `update_quick_win` | |
| `deleteQuickWinAction` | — | **Excluído** (admin delete) |
| `create/updateIncidentAction` | `create/update_sla_incident` | list |
| `deleteIncidentAction` | — | **Excluído** |
| `create/update/deleteOperationCostAction` | `create/update_operation_cost` / **`end_operation_cost`** | MCP sem delete |
| `createMeetingAction` | `create_meeting` | |
| `updateMeetingAction` | `get_meeting` / `update_meeting` | Granola: `granola_suggestion_text`, `granola_source_ref`, `granola_captured_at` — **sem sync externo** |
| `deleteMeetingAction` | — | **Excluído** |
| agenda / next steps | `list/add/update_meeting_agenda_item`, `list/add/update_meeting_next_step` | |
| `createDecisionAction` | `create_decision` | |
| `updateDecisionAction` | `get_decision` / `update_decision` | |
| `deleteDecisionAction` | — | **Excluído** |
| `createPersonAction` | `create_person` | |
| `updatePersonAction` | `get_person` / `update_person` | |
| `archivePersonAction` | `archive_person` | admin |
| `createTaskAction` | `create_task` | entrega (frente) |
| `createAreaTaskAction` | `create_area_task` | `list_tasks` + `area_tasks_only: true` |
| `updateTaskAction` / `changeTaskStatusAction` | `update_task` / `change_task_status` | |
| `deleteTaskAction` | `delete_task` | admin + `confirm: true`; hard delete + cascata de subtarefas |
| `create/updateTaskCommentAction` | `add_task_comment` | update/delete comment não exposto |
| `create/updateOperationCommentAction` | `list/add/update_operation_comment` | sem delete |
| `assign/updateOperationVillainAction` | `assign_operation_villain` / `update_operation_villain` | `list_operation_villains` |
| `deleteOperationVillainAction` | — | **Excluído** (admin) |
| `create/update/archive/restoreServiceProductAction` | `create/update/archive/restore_service_product` | admin; `description` até 20 000 chars (markdown) |
| — | `list_service_products` | read; devolve `description` e `content_ref` por produto |
| `create/archive/restoreQuickWinCatalogAction` | `create/archive/restore_quick_win_catalog_item` | admin |
| `saveBriefingAction` | `get/upsert_operation_briefing` | |
| `upsertDiagnosticAction` | `get_client_diagnostic` / `upsert_client_diagnostic` | |
| `saveManagementDiagnosticAction` | `save_management_diagnostic` | Recomputa scores **local** (sem job/API) |
| `deleteDiagnosticAction` | — | **Excluído** |
| anexos | `list/upload/get_attachment_download_url` | path `operation_id/` |
| convites / tokens MCP / Bitwarden / links públicos | — | **Excluído** (segurança) |
| `execute_sql` | — | **Proibido** |

## Contrato — semântica (Assis Sat)

| Campo | Significado |
|---|---|
| `start_date` | Onboarding / início |
| `first_billing_date` | 1ª cobrança (calendário completo) |
| `payment_day_of_month` | Dia recorrente mensal |
| `implementation_fee` + `implementation_fee_paid` | Taxa paga sem data de pagamento |
| `notes` | Aceite WhatsApp |

## Migrations (épico MCP)

1. `20261107040000_client_contracts_implementation_fee.sql`
2. `20261107050000_client_contracts_billing_semantics.sql`
3. `20261107060000_client_contracts_metadata_only.sql`

## Testes

- `mcp-dispatch-access.test.ts` — read token vs todos writes/admin
- `mcp-handler-admin-guards.test.ts` — handlers `mcpRequireAdmin` com perfil member
- `npm run test:mcp-expanded-rls` — contrato metadata-only + isolamento operação
- `assis-sat-field-mapping.test.ts`

## Limites honestos restantes

| Fluxo | Motivo |
|---|---|
| `delete*` (contrato, QW, decisão, reunião, incidente, vilão, comentário) | Política: sem delete destrutivo nesses fluxos; tarefa tem `delete_task` admin explícito |
| `inviteUserAction`, tokens MCP, Bitwarden, `create/revokePublicLinkAction` | Segurança / outbound |
| `updateMeetingAction` bulk agenda/next-step delete | UI faz merge complexo; MCP usa ferramentas de pauta granulares |
| `createTaskFromMeetingNextStepAction` | Pode ser feito via `create_task` manualmente (gap menor) |
| Granola API sync | Não existe job MCP — só campos editáveis na reunião |
