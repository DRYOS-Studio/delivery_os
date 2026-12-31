# Database Schema

**Última análise**: 2026-12-30 (`google_calendar_integration`, `task_webhook_outbound`, `partner_commission_rules_v2`, `delivery_system_settings`)
**Projeto Supabase**: `Delivery OS` (`tmsaucxoeqpfluzwrwkc`)
**Schema**: `public`

Referência viva das tabelas vivas. Atualizar a cada migration. **Antes de criar tabela nova**, consultar este doc + buscar no banco vivo (vide CLAUDE.md "Antes de criar qualquer tabela no banco").

---

## Índice por módulo

| Módulo | Tabelas | Total |
|---|---|---|
| **Cliente** | `clients`, `client_sensitive_contacts`, `client_web_profiles`, `client_custom_field_definitions`, `client_custom_field_values`, `client_contracts`, `client_contract_gates`, `client_registration_invitations`, `repository_links`, `client_tech_items`, `client_software_items` | 11 |
| **Operação** | `operations`, `operation_financials` | 2 |
| **Entrega** | `frentes`, `allocations`, `allocation_cost_metrics`, `tasks`, `task_status_catalog`, `task_assignees`, `task_files`, `task_delivery_versions`, `task_review_events`, `task_design_references`, `task_checklist_items`, `task_templates`, `task_template_items` | 13 |
| **Pessoas** | `persons`, `person_external_contacts`, `person_compensation` | 3 |
| **Briefing** | `briefings`, `briefing_versions` | 2 |
| **Reuniões / Decisões** | `meetings`, `meeting_attendees`, `meeting_agenda_items`, `meeting_agenda_next_steps`, `decisions`, `operation_risk_blockers` | 6 |
| **Anexos** | `attachments` | 1 |
| **Acesso público** | `public_links` | 1 |
| **SLA** | `sla_incidents` | 1 |
| **Vilões (catálogo)** | `villains` | 1 |
| **Operação × Vilão** | `operation_villains`, `operation_villain_narratives` | 2 |
| **Diagnóstico** | `diagnostics` | 1 |
| **Quick Wins** | `quick_wins`, `quick_win_impacts` | 2 |
| **Profiles** | `profiles` | 1 |
| **Integração (MCP)** | `profile_agent_tokens`, `mcp_idempotent_responses` | 2 |
| **Integração (webhooks tarefa)** | `task_webhook_destinations`, `task_webhook_destination_secrets`, `task_webhook_outbox`, `task_webhook_enqueue_errors` | 4 |
| **Auth · Scope** | `operation_members`, `profile_areas`, `areas`, `area_clients`, `area_operations` | 5 |
| **Operação · Custos** | `operation_costs` | 1 |
| **Catálogo · Produtos** | `service_products` | 1 |
| **Catálogo · Quick Wins** | `quick_win_catalog` | 1 |
| **Notificações** | `notifications_log` | 1 |
| **Auditoria** | `activity_events` | 1 |
| **Comentários** | `task_comments`, `operation_comments` | 2 |
| **Parceiros (portal)** | `referral_partners`, `partner_referrals`, `partner_commission_payouts` | 3 |
| **Cliente · recebimento** | `client_charge_disbursements` | 1 |
| **Financeiro Dryos** | `company_payables`, `accounts_payable`, `financial_settings`, `financial_liabilities`, `contract_price_steps`, `asaas_webhook_events` | 6 |
| **Sistema (Delivery)** | `delivery_system_settings` | 1 |
| **Total atual** | | **71** |

---

## Tabelas

### `task_status_catalog` — status configuráveis de tarefa

Catálogo admin (`task_status_catalog`): `key` slug estável (FK em `tasks.status` e `task_template_items.default_status`), `label` PT, `pill_variant`, `sort_order`, `semantic_category` (`open` | `in_progress` | `waiting` | `review` | `done`), `is_system`, `is_active`, `archived_at`. Seeds: `todo`, `doing`, `waiting_client`, `blocked`, `review`, `done`. Helpers `task_status_is_done(text)` / `task_status_is_open(text)` (EXECUTE para `authenticated`, `service_role`) alimentam o trigger `manage_task_completed_at` e métricas de aberta/concluída. RLS: leitura para `authenticated`; escrita só admin. `tasks.status` é `text` com FK — enum `task_status` removido (migration `20261218193000`; grants em `20261221201000`).

### `task_templates` / `task_template_items` — biblioteca global de modelos de tarefa

Fora de Operações: metadados (`name`, `description`, `category`, `tags`, `archived_at`, `created_by`) + itens ordenados com subtarefas (`parent_item_id`), placeholders no título, `due_offset_days` (D+N), `default_status` → `task_status_catalog.key`, `task_kind` (`general`|`design`; apply automático só `general` por enquanto).

RLS: `authenticated` leitura e gestão (time interno); sem DELETE direto — itens substituídos na UI; template arquiva com `archived_at`. Migration `20261218200000`.

### Tarefas · Design, revisão e arquivos (migrations `20261203173000`–`20261203173200`)

- `tasks` ganhou `task_kind` (`general` padrão | `design`), `design_briefing`, `design_copy`, `design_format`, `design_dimensions`, `design_quantity`, `design_reviewer_id` (→ profiles, validado por trigger com acesso real), `design_approved_version_id/by/at` (só RPC). `task_status` ganhou `review`.
- `task_files` — metadados de arquivo privado (bucket `task-comment-files`): `purpose` comment|reference|delivery, `comment_id` (FK composta com `task_id`, RESTRICT), `storage_path = <task_id>/<id>`, `size_bytes` 1..5 MiB, `mime_type` allowlist, `verified_at`. RLS: leitura `can_see_task` (pendente só ao uploader/admin); insert uploader + `can_write_task`; delete autor/admin, nunca arquivo de versão.
- `task_delivery_versions` — imutável, `version_no` por tarefa, uma `is_current`; escrita só por `create_design_delivery_version` (arquivo) ou `register_design_delivery_version` (link/descrição, DRY-295). Migration aditiva `20261203204500_mcp_design_delivery_versions.sql` torna `file_id` nullable e adiciona `delivery_url`/`delivery_description`. CHECK exige arquivo XOR (link e/ou descrição); http/https sem espaços até 2000, descrição não vazia até 5000. Mantém FKs, índice único parcial e ACL sem escrita autenticada direta, sem novo histórico.
- `task_review_events` — trilha submitted/approved/changes_requested/version_added com `actor_profile_id = auth.uid()`; escrita só por RPC.
- `task_design_references` — links http/https; `task_checklist_items` — checklist por tarefa. Ambas: leitura `can_see_task`, escrita `can_write_task`.
- Funções: `can_write_task`, `design_profile_can_access` (sem grant a clientes), `list_design_reviewers`, `finalize_task_file`, `create_design_delivery_version`, `submit_design_review`, `decide_design_review`. `task_comments_scoped_insert` passou a exigir `can_write_task`.
- DRY-295: `register_design_delivery_version(uuid,text,text,text)` é SECURITY DEFINER, search_path fixo, auth.uid obrigatório + can_write_task + perfil interno com acesso real, lock FOR UPDATE, sequência única, invalidação atômica de todas as colunas de aprovação, eventos `version_added` + `submitted` e `status=review` na mesma transação (migration `20261209160000_design_delivery_link_submit_review.sql`). `get_design_delivery_summaries(uuid[])` é SECURITY INVOKER/RLS, até 50 tarefas, versão atual e último evento por versão; sem histórico ilimitado/download URLs. Ambas somente authenticated (sem PUBLIC/anon); `create_design_delivery_version` (arquivo) e `submit_design_review` inalterados para entrega por upload.

> **⚠️ Nota de RLS (pós `operation-members` #80):** as policies `*_authenticated_full` / `authenticated_full_access` citadas nas seções abaixo foram **substituídas** por policies `*_scoped_*` que filtram via `can_see_operation()`. Member só vê dados de Operações em que foi atribuído (`operation_members`); admin vê tudo. Exceções globais: `villains`, `service_products`, `quick_win_catalog`, `task_templates` / `task_template_items` (catálogos/bibliotecas, abertos a `authenticated`). Detalhe completo na seção `operation_members`.

### `client_custom_field_definitions` / `client_custom_field_values` — campos personalizados do Cliente

Catálogo admin (`client_custom_field_definitions`): `field_key` snake_case estável (imutável), `label`, `field_type` (text, long_text, number, currency, date, select, multi_select, url), `options` JSON para seleções, `sort_order`, `is_required`, `visible_to_members`, `show_in_registration`, `archived_at`.

Valores por cliente (`client_custom_field_values`): PK `(client_id, field_definition_id)`, coluna `value` JSON validada por trigger conforme tipo.

RLS: definições — admin CRUD; membros leem só definições ativas com `visible_to_members`. Valores — admin CRUD; membros leem valores de campos visíveis em clientes cuja Operação enxergam via `can_see_operation`.

### `clients` — empresa atendida pela DRYOS

Origem de Operações, Pessoas externas, Credenciais (v2). **Campos sensíveis** (CNPJ/CPF, endereço, e-mails/telefones de contato, rep. legal CPF/e-mail) migraram para `client_sensitive_contacts` (RLS admin-only SELECT).

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | gen_random_uuid() |
| `name` | text NOT NULL | nome fantasia / uso interno |
| `slug` | text UNIQUE NOT NULL | URL-safe |
| `legal_name`, `trade_name` | text | razão / fantasia (PJ) |
| `person_type`, `profession`, `marital_status` | text | qualificação contratual |
| `medical_specialty` | text | especialidade médica opcional (visível a membros) |
| `legal_representative_name`, `legal_representative_role`, `legal_representative_marital_status` | text | rep. legal (sem CPF/e-mail aqui) |
| `notes` | text | livre |
| `journey_status` | enum `client_journey_status` | jornada comercial |
| `onboarding_d0` | date | D0 gravado na aplicação do modelo de entrada |
| `intake_hold_reason` | text | motivo quando aguarda cronograma ou D0 |
| `intake_held_at` | timestamptz | instante da pausa de cronograma |
| `created_at`, `updated_at`, `archived_at` | timestamptz | soft-delete via `archived_at` |

RLS: `clients_scoped_select` — membro vê Clientes das Operações atribuídas; **não** lê `client_sensitive_contacts`.

### `client_sensitive_contacts` — contatos e documentos (admin)

1:1 com `clients.client_id` PK. Backfill a partir de colunas antigas de `clients` (migration `20261202150000`).

RLS: **somente** `is_admin()` em SELECT/INSERT/UPDATE/DELETE.

### `client_web_profiles` — site e redes sociais

Múltiplos por `kind` (`website`, `instagram`, `tiktok`, `google_business`): `url`, `label` opcional, `sort_order`, `archived_at`.

RLS: membro alocado **lê**; **escreve** só admin. MCP: `list/create/update/archive_client_web_profile`.

### `client_registration_invitations` — convite de autocadastro por link

Token em `token_hash` (SHA-256); `token_encrypted` só para copiar link no admin. Submissão em `submitted_payload` (JSON) até `approve` criar `clients` + `client_software_items`.

Status enum: `enviado`, `preenchido`, `aprovado`, `expirado`, `cancelado`.
RLS: admin only (`is_admin()`). Público acessa via service role + validação de token nas Server Actions.

Migration: `20261109180000_client_registration_invitations.sql`

### `repository_links` — repositórios Git (múltiplos por escopo)

| Coluna | Tipo | Notas |
|---|---|---|
| `client_id` | uuid NOT NULL | âncora RLS |
| `operation_id`, `frente_id` | uuid NULL | escopo Operação/Frente; ambos null = nível Cliente |
| `label` | text NOT NULL | nome/finalidade do repo |
| `url` | text NOT NULL | https, validado no app |
| `notes` | text | opcional, curto |

Migration `20261108040000` importa colunas legadas `git_repository_url` (se existirem) com label `Principal` **sem** remover as colunas singulares. A remoção fica em `20261108050000_drop_legacy_git_repository_url_columns.sql` (após deploy do app novo). Ver `docs/ROLLOUT_REPOSITORY_TOOLING.md`.

### `client_tech_items` — stack técnica (dev/infra)

| Coluna | Tipo | Notas |
|---|---|---|
| `name` | text NOT NULL | texto livre |
| `category` | text | ex.: cloud, linguagem, `n8n_webhook` |
| `operation_id` | uuid FK → `operations` | opcional — escopo por operação (webhook n8n) |
| `url` | text | https opcional (docs/console) |
| `notes` | text | opcional |

Webhook n8n: prioridade `resolve_operation_notification_webhook(operation_id)` → item `n8n_webhook` → `operations.notification_webhook_url` (legado).

### `client_software_items` — softwares que o cliente usa

| Coluna | Tipo | Notas |
|---|---|---|
| `name` | text NOT NULL | texto livre (sem catálogo fechado) |
| `purpose` | text | finalidade no cliente |
| `url` | text | opcional — acesso ao **workspace/sistema do cliente**, não só site do fornecedor |
| `notes` | text | opcional |

Escrita (tech/software): admin. Repositórios em Operação/Frente: membro com `can_see_operation`.

---

### `client_acquisition_costs` — CAC (custos de aquisição do cliente)

Lançamentos pontuais (anúncios, horas comerciais, comissão, ferramentas). **Não** entram na margem mensal da operação. Admin-only (RLS `is_admin()`).

| Coluna | Tipo | Notas |
|---|---|---|
| `client_id` | uuid FK → clients | CASCADE |
| `spent_on` | date | data do gasto |
| `description` | text | até 500 chars |
| `category` | enum `client_acquisition_cost_category` | ver labels na UI |
| `amount` | numeric(14,2) | > 0 |

Migration: `20261110400000_client_acquisition_costs.sql`

Coluna opcional `referral_partner_id` → `referral_partners` (comissão de indicação atribuída ao parceiro). Migration: `20261129160000_referral_partners_portal.sql`.

### `client_contracts` — contrato comercial (arquivo + metadados)

Metadados financeiros e PDF/arquivo no bucket privado `contracts` (Storage path prefixado com `<client_id>/`). Apenas **admin** via RLS e policies de Storage. `uploaded_by` → `profiles`.

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `client_id` | uuid NOT NULL → clients (CASCADE) | |
| `operation_id` | uuid → operations | nullable; SET NULL; trigger exige mesmo `client_id` |
| `label` | text NOT NULL | CHECK trim length ≥ 2 |
| `monthly_value` | numeric(14,2) | nullable |
| `implementation_fee` | numeric(14,2) | nullable; taxa de implantação única (≥0) |
| `implementation_fee_paid` | boolean NOT NULL default false | quitada sem data obrigatória |
| `first_billing_date` | date | nullable; 1ª cobrança (distinto de `payment_day_of_month`) |
| `currency` | text NOT NULL default `BRL` | |
| `reajuste_notes` | text | nullable |
| `start_date`, `end_date` | date | nullable; CHECK `end >= start` quando ambos |
| `payment_day_of_month` | int | nullable; 1–30 (meses curtos: vencimento no último dia na geração) |
| `status` | enum `client_contract_status` | `rascunho` \| `aguardando_assinatura` \| `em_teste` \| `vigente` \| `encerrada` |
| `status_changed_at` | timestamptz | nullable em legado; preenchido pelo banco nas trocas de status |
| `implementation_fee_date` | date | nullable; data de referência da cobrança de implantação |
| `notes` | text | nullable |
| `storage_path` | text nullable | Arquivo opcional; se presente, CHECK prefix `<client_id>/` |
| `filename`, `mime_type` | text | |
| `size_bytes` | bigint | CHECK > 0 e ≤ 50 MB |
| `uploaded_by` | uuid → profiles | SET NULL |
| `created_at`, `updated_at` | timestamptz | |
| `zapsign_doc_token` | text | nullable; token do documento ZapSign (unique when set) |
| `zapsign_env` | text | `sandbox` \| `production` |
| `signature_status` | text | estado da assinatura ZapSign (paralelo ao status comercial) |
| `signature_sent_at`, `signature_completed_at`, `signature_last_checked_at` | timestamptz | |
| `signature_error` | text | último erro de envio/download |
| `signed_file_sha256` | text | hash do PDF assinado guardado |
| `original_storage_path` | text | PDF aprovado antes da troca pelo assinado |

### `client_contract_signers` — signatários ZapSign

Admin-only (RLS). Links de assinatura por signatário; não expor via MCP.

### `zapsign_webhook_events` — log idempotente de webhooks

Admin SELECT; insert via `service_role`. `dedupe_key` unique.

Trigger `set_client_contracts_updated_at`. Trigger `trg_activity_client_contracts_aiud` → `activity_events` (`subject_type = client_contract`). Triggers de trava de entrada (`client_contracts_gate_rules`, `client_contracts_sync_onboarding_d0`) para clientes em `client_contract_gates`.

### `client_contract_gates` — trava de contrato na entrada

Uma linha por cliente novo (pós-migration): sem linha = cliente legado isento. Liberação manual: admin define só `override_reason`; o trigger preenche `override_at`/`override_by` (permanente, sem revogação). Funções auxiliares (`sync_client_onboarding_d0_from_contracts`, etc.) sem `GRANT` para `anon`/`authenticated` (não expostas via RPC). RLS: admin SELECT/UPDATE; INSERT só via trigger em `clients`; membro sem leitura.

| Coluna | Tipo | Notas |
|---|---|---|
| `client_id` | uuid PK → clients | CASCADE |
| `created_at` | timestamptz | |
| `override_reason` | text | 3–500 chars quando liberado |
| `override_by` | uuid → auth.users | |
| `override_at` | timestamptz | |

---

### `client_charges` — cobranças previstas/recebidas (Fase 1)

Registro interno de caixa por cliente/contrato/operação. Sem gateway nesta fase; `external_provider` / `external_id` reservados. Admin-only (RLS). Activity: `subject_type = client_charge`.

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `client_id` | uuid → clients | CASCADE |
| `client_contract_id` | uuid → client_contracts | nullable; avulsa pode ou não ter contrato |
| `operation_id` | uuid → operations | SET NULL; inferida na geração |
| `charge_type` | enum | `mensalidade` \| `implantacao` \| `avulsa` |
| `competence` | date | 1º dia do mês (mensalidade) ou referência |
| `due_date` | date | vencimento |
| `amount` | numeric(14,2) | > 0 |
| `status` | enum | `prevista` \| `emitida` \| `paga` \| `atrasada` \| `cancelada` |
| `paid_at` | date | nullable |
| `paid_amount` | numeric(14,2) | parcial permitido (≤ amount) |
| `payment_method` | text | nullable |
| `notes` | text | |
| `external_provider` / `external_id` | text | futuro emissor/gateway |
| `gateway_fee` | numeric(14,2) | taxa gateway/cartão (≥0) |
| `net_received` | numeric(14,2) | líquido em caixa |
| `settled_at` | date | data efetiva no banco (caixa) |

Índice único parcial `(client_contract_id, charge_type, competence)` para geração idempotente.

---

### `client_charge_disbursements` — despesas do recebimento (comissão ao parceiro)

Lançadas após o pagamento da cobrança (`client_charges.paid_amount` > 0). Categoria `comissao` aceita `referral_partner_id` opcional; `outros` não pode ter parceiro. `operation_cost_id` (UNIQUE com `client_charge_id`) amarra auto-lançamento ao custo de comissão da operação. Migration: `20261130210000_ccd_operation_cost_id.sql`. Colunas `commission_disbursement_kind` (`percent` \| `fixed_monthly`) e `charge_competence_month` (unicidade fixo por custo+mês): `20261230130000_partner_commission_rules_v2.sql`. `paid_at` null = parceiro a receber; preenchido = já pago (visível no portal). Fonte **canônica** de comissão no `/parceiro`; legado (custos operação/CAC) no RPC só quando o cliente não tem despesa de comissão no recebimento. `partner_commission_payouts` manual (`source_charge_disbursement_id IS NULL`) = ajustes avulsos. Admin ALL; parceiro SELECT só linhas com seu `referral_partner_id`. Migration: `20261130120000_client_charge_disbursements.sql`.

| Coluna | Tipo | Notas |
|---|---|---|
| `client_charge_id` | uuid → client_charges | CASCADE |
| `client_id` | uuid → clients | denormalizado |
| `category` | enum | `comissao` \| `outros` |
| `amount` | numeric(14,2) | > 0 |
| `referral_partner_id` | uuid → referral_partners | nullable; portal só se preenchido |
| `paid_at` | date | pagamento ao parceiro |
| `due_date` | date | vencimento editável (categoria `outros`) |

---

### `financial_settings` — caixa base global (singleton)

Uma única linha (`id` fixo). Saldo inicial de caixa e data de referência para relatórios. Admin-only (RLS). Migration: `20261228160000_financial_clarity_pr1.sql`.

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | singleton `00000000-0000-0000-0000-000000000001` |
| `initial_cash_balance` | numeric(14,2) | pode ser negativo (ajuste CFO PR2) |
| `initial_cash_date` | date | nullable; saldo de abertura do dia (≥) |
| `monthly_profit_goal` | numeric(14,2) | meta DRE competência (default 25000) |
| `notes` | text | |
| `created_at`, `updated_at` | timestamptz | |

---

### `accounts_payable` — contas a pagar reais (saídas de caixa)

Lançamentos reais de saída com competência, vencimento, baixa e vínculo opcional a `operation_costs` (geração mensal idempotente) e guia DAS (`kind = tax_das`, uma por competência). Status: `prevista` \| `paga` \| `cancelada`. RLS admin-only. Migration: `20261228200000_financial_clarity_pr2_accounts_payable.sql`.

| Coluna | Tipo | Notas |
|---|---|---|
| `description` | text | obrigatório |
| `category` | enum | ferramentas \| servicos \| time \| impostos \| outros |
| `kind` | enum | operation_cost \| tool_subscription \| contractor \| tax_das \| other |
| `competence_month` | date | 1º dia do mês |
| `due_date` | date | vencimento |
| `amount` | numeric(14,2) | > 0 |
| `status` | enum | prevista \| paga \| cancelada |
| `paid_at` / `paid_amount` | date / numeric | quando paga |
| `operation_id` | uuid | opcional |
| `operation_cost_id` | uuid | opcional; UNIQUE com competência (ativo) |
| `liability_id` | uuid | opcional; parcela de `financial_liabilities` |
| `legacy_company_payable_id` | uuid | migração idempotente de `company_payables` |
| `auto_generated` | boolean | rotina mensal |

---

### `financial_liabilities` — passivos e dívidas Dryos

Empréstimos, parcelamentos, cartão etc. Saldo devedor abatido opcionalmente ao pagar `accounts_payable` vinculado. RLS admin-only. PR3: `20261228210000_financial_clarity_pr3_dre_liabilities_asaas.sql`.

### `contract_price_steps` — degraus de mensalidade por contrato

`effective_from` (1º dia do mês), `monthly_amount` vigente na geração de `client_charges`. UNIQUE `(contract_id, effective_from)`. RLS admin-only.

### `asaas_webhook_events` — log idempotente webhook Asaas

`event_id` UNIQUE, `payload` jsonb, ligação opcional a `client_charges`. RLS admin-only.

Coluna `client_charges.asaas_payment_id` (text, UNIQUE parcial) para baixa automática.

---

### `company_payables` — contas a pagar internas Dryos

Lançamento manual de saídas de caixa (ferramentas, serviços, time, impostos). Opcional `client_id` / `operation_id` para rastreio. `voided_at` anula sem apagar. `recurrence_monthly` habilita duplicar próximo mês na UI. RLS admin-only. Migration: `20261130130000_company_payables.sql`.

| Coluna | Tipo | Notas |
|---|---|---|
| `description` | text | 1–500 chars |
| `category` | enum | ferramentas \| servicos \| time \| impostos \| outros |
| `amount` | numeric(14,2) | > 0 |
| `due_date` | date | vencimento |
| `paid_at` / `paid_amount` | date / numeric | par obrigatório quando pago |
| `payment_method` | text | forma |
| `notes` | text | observações |
| `client_id` / `operation_id` | uuid | opcional |
| `recurrence_monthly` | boolean | default false |
| `voided_at` | timestamptz | soft void |

---

### `activity_events` — histórico de mudanças (audit trail)

Eventos gerados por triggers em `clients`, `operations`, `frentes`, `tasks`, `task_assignees` (responsáveis) e `client_contracts`, e por RPC a partir de ações admin em `profiles` (convite, troca de papel, vínculo de pessoa). Cada linha referencia o assunto (`subject_type` + `subject_id`), denormaliza `operation_id` / `client_id` quando aplicável e guarda `actor_profile_id` = `auth.uid()` no momento da mudança. Assunto `profile` é visível só para admin (`can_read_activity_subject`).

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `subject_type` | enum `activity_subject_type` | client \| operation \| frente \| task \| client_contract \| profile |
| `subject_id` | uuid NOT NULL | id do registro no tipo acima |
| `operation_id` | uuid → operations | nullable (client puro) |
| `client_id` | uuid → clients | nullable |
| `action` | text | ex.: `created`, `updated`, `assignee_added` |
| `field_key` | text | coluna lógica alterada, se houver |
| `old_value`, `new_value` | jsonb | snapshot compacto; null em creates |
| `metadata` | jsonb | reservado |
| `actor_profile_id` | uuid → profiles | FK opcional (SET NULL) |
| `actor_name` | text | snapshot do ator no INSERT (`profiles.name` ou parte local do e-mail); ignora RLS de leitura |
| `created_at` | timestamptz | |

RLS: SELECT quando `can_read_activity_subject(subject_type, subject_id)`. Inserts via funções/triggers SECURITY DEFINER (`log_activity_event_system`); não há policy de INSERT para `authenticated` direto na tabela.

---

### `task_comments` — comentário em tarefa

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `task_id` | uuid → tasks | CASCADE |
| `body` | text | 1–8000 chars |
| `author_profile_id` | uuid → profiles | default `auth.uid()` |
| `created_at`, `updated_at` | timestamptz | trigger `set_updated_at` |

RLS: SELECT `can_see_task(task_id)`; INSERT se `can_see_task` e autor = `auth.uid()`; UPDATE/DELETE autor ou `is_admin()`.

---

### `operation_comments` — comentário na Operação

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `operation_id` | uuid → operations | CASCADE |
| `body` | text | 1–8000 chars |
| `author_profile_id` | uuid → profiles | default `auth.uid()` |
| `created_at`, `updated_at` | timestamptz | |

RLS: SELECT `can_read_operation(operation_id)`; INSERT `can_see_operation` e autor; UPDATE/DELETE `can_read_operation` e (autor ou admin).

---

### `persons` — pessoa interna ou externa

Discriminada por `kind`; campos mutuamente exclusivos via CHECK constraint.

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `kind` | enum `person_kind` | `internal` (DRYOS) ou `external` (do Cliente) |
| `name` | text NOT NULL | |
| `email` | text | nullable |
| `whatsapp` | text | nullable; E.164 (`+DDI…`) para notificações Zernio |
| `specialty` | text | NOT NULL se `internal`, NULL se `external` |
| `external_role` | text | NOT NULL se `external`, NULL se `internal` |
| `client_id` | uuid → clients (RESTRICT) | NOT NULL se `external`, NULL se `internal` |
| *(compensação)* | — | `hourly_rate`, `monthly_compensation`, `contracted_weekly_hours` em `person_compensation` (RLS admin-only). |
| `created_at`, `updated_at`, `archived_at` | timestamptz | |

CHECK `chk_persons_kind_consistency`: garante exclusividade.

RLS `persons_scoped_select`: admin; interna com alocação em op visível; interna ligada ao `profiles.person_id` do usuário; interna de colega na mesma operação (`operation_members` + `profiles.person_id`); externa do cliente com op visível; interna em tarefa de área concedida.

---

### `person_compensation` — compensação da Pessoa (admin-only)

1:1 com `persons`. RLS: somente `is_admin()`.

| Coluna | Tipo | Notas |
|---|---|---|
| `person_id` | uuid PK → persons | |
| `hourly_rate` | numeric(10,2) | nullable |
| `monthly_compensation` | numeric(12,2) | nullable |
| `contracted_weekly_hours` | numeric(5,2) | nullable (externos) |
| `created_at`, `updated_at` | timestamptz | |

---

### `operations` — contrato comercial (grupo do catálogo)

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `client_id` | uuid NOT NULL → clients (RESTRICT) | |
| `catalog_group` | enum `catalog_offer_group` | nullable; linha de produto (FD, Automações, DRYOS OS, Revenue, Studio) |
| `product_line` | enum `product_line` | **legado** core / spark / studio — nullable; deprecado em favor de `catalog_group` |
| `name` | text NOT NULL | |
| `status` | enum `operation_status` default `em_construcao` | ativos: em_construcao / em_operacao / janela_critica · terminais: concluida / cancelada (e arquivada, legado — nunca escrito). Terminal e `archived_at` são eixos distintos: terminal sai dos agregados, `archived_at` tira da vista |
| *(financeiro)* | — | MRR, recorrência, custo fixo mensal, alíquota e webhook de notificação migrados para `operation_financials` (RLS admin-only). Colunas removidas de `operations`. |
| `start_date`, `end_date` | date | nullable; Tipo C/E não tem fim (validado via Frente) |
| `response_hours` | int | SLA prometido pra primeira resposta. CHECK 0-720. Null = sem SLA |
| `resolution_hours` | int | SLA prometido pra resolução total. CHECK 0-720. Null = sem SLA |
| `is_delivery` | boolean NOT NULL default true | false = operação puramente financeira; excluída do Painel `/` |
| `created_at`, `updated_at`, `archived_at` | timestamptz | |

---

### `operation_financials` — financeiro da Operação (admin-only)

1:1 com `operations`. RLS: somente `is_admin()`. Member não tem SELECT nem via MCP com JWT de membro.

| Coluna | Tipo | Notas |
|---|---|---|
| `operation_id` | uuid PK → operations | |
| `recurrence` | enum `recurrence` | mensal / trimestral / anual / unica; nullable |
| `monthly_recurring_revenue` | numeric(14,2) | nullable |
| `monthly_fixed_cost` | numeric(12,2) | legado; preferir `operation_costs` |
| `tax_rate_pct` | numeric(5,2) | nullable; alíquota sobre MRR |
| `notification_webhook_url` | text | webhook n8n por Operação |
| `created_at`, `updated_at` | timestamptz | |

---

### `frentes` — fluxo de entrega dentro de uma Operação

Status acionável validado no banco (CHECK).

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `operation_id` | uuid NOT NULL → operations (RESTRICT) | |
| `name` | text NOT NULL | |
| `cycle_type` | enum `frente_cycle_type` | a / b / c / d / e |
| `domain` | enum `frente_domain` | infra / dados_analiticos / dados_tecnicos |
| `phase` | enum `frente_phase` default `descoberta` | descoberta / execucao / entrega / encerrada |
| `actionable_status` | text NOT NULL | CHECK `char_length >= 15` + NOT IN lista de genéricos |
| `actionable_status_since` | timestamptz default now() | |
| `responsible_person_id` | uuid → persons (SET NULL) | |
| `product_id` | uuid → service_products (SET NULL) | opcional; produto comercial DRYOS associado |
| `start_date`, `end_date` | date | |
| `created_at`, `updated_at`, `archived_at` | timestamptz | |

CHECKs `chk_frentes_actionable_status_min_length` + `chk_frentes_actionable_status_not_generic` garantem "status acionável" (princípio 04).

Index parcial `idx_frentes_actionable_status_since_active` em `(actionable_status_since ASC) WHERE archived_at IS NULL` otimiza queries de staleness (Home + sidebar badge).

---

### `allocations` — relação Pessoa × Frente

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `person_id` | uuid NOT NULL → persons (CASCADE) | |
| `frente_id` | uuid NOT NULL → frentes (CASCADE) | |
| `role` | enum `allocation_role` | responsavel / executor / aprovador / plantao |
| `capacity_weekly_pct` | numeric(5,2) NOT NULL default 0 | CHECK 0..100 (legacy; usado se weekly_hours null) |
| *(métricas de custo)* | — | `weekly_hours`, `monthly_cost` em `allocation_cost_metrics` (RLS admin-only). |
| `start_date` | date NOT NULL default current_date | |
| `end_date` | date | nullable |
| `created_at`, `updated_at` | timestamptz | sem `archived_at` — é puro relacionamento |

---

### `allocation_cost_metrics` — custo da alocação (admin-only)

1:1 com `allocations`. RLS: somente `is_admin()`.

| Coluna | Tipo | Notas |
|---|---|---|
| `allocation_id` | uuid PK → allocations | |
| `weekly_hours` | numeric(5,2) | nullable |
| `monthly_cost` | numeric(12,2) | nullable; quando preenchido, ignora cálculo por horas |
| `created_at`, `updated_at` | timestamptz | |

---

### `tasks` — tarefa de entrega (Frente) OU tarefa de área (Operação)

Cobre o gap entre Decisão (perpétuo), Reunião (touchpoint), SLA Incident (não-planejado) e Quick Win (vinculado a vilão). Interna — não aparece em `/public/[token]`.

**XOR entrega/área:** uma tarefa é **de entrega** (`area NULL` + `frente_id` obrigatório, visível à Operação) **ou** **de área** (`area` setada + `frente_id NULL`, transversal à Operação, visível só a admin + quem é da área). `operation_id` está sempre presente.

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | gen_random_uuid() |
| `operation_id` | uuid NOT NULL → operations (CASCADE) | sempre presente; em task de entrega é derivado da Frente (trigger `sync_task_operation`) |
| `frente_id` | uuid → frentes (CASCADE) | **nullable**; obrigatório em task de entrega, NULL em task de área (CHECK `check_tasks_area_xor_frente`) |
| `area_id` | uuid → areas (RESTRICT) | nullable; FK p/ catálogo dinâmico `areas`. Setada = task de área (sem Frente, gated por área **+ concessão**, não mais global). Write-once (trigger) |
| `title` | text NOT NULL | CHECK length ≥ 3 |
| `description` | text | markdown livre, nullable |
| `status` | enum `task_status` | `todo` / `doing` / `blocked` / `done`, default `todo` |
| `parent_task_id` | uuid → tasks (CASCADE) | nullable; subtarefa aponta pro pai. CHECK anti-self + trigger `enforce_task_parent` (1 nível, mesma Frente; **proibido em task de área**). Deletar pai → CASCADE apaga filhas |
| `start_date` | date | nullable; data de início planejada. CHECK `check_tasks_start_before_due`: `start_date <= due_date` quando ambos preenchidos |
| `due_date` | date | granularidade dia |
| `tags` | text[] | livre; dedup no front |
| `quick_win_id` | uuid → quick_wins (SET NULL) | vínculo opcional |
| `sla_incident_id` | uuid → sla_incidents (SET NULL) | vínculo opcional |
| `source_meeting_id` | uuid → meetings (SET NULL) | reunião de origem (próximo passo promovido) |
| `created_at`, `updated_at`, `completed_at` | timestamptz | `completed_at` auto-managed por trigger |

> Responsáveis migraram de `assignee_person_id` (single, removido em `20260610120000`) pra N:N via `task_assignees`.

Trigger `manage_task_completed_at` (BEFORE INSERT OR UPDATE): set quando status → `done`, clear quando sai de `done`.
Trigger `sync_task_operation` (BEFORE INSERT OR UPDATE OF frente_id, operation_id): quando há Frente, deriva/valida `operation_id = frente.operation_id` (raise em mismatch).
Trigger `enforce_task_parent`: hierarquia de subtarefa trava em **1 nível** + **mesma Frente**; **proibida em task de área**. Sem rollup de status.
Indexes: `(frente_id, status)`, `parent_task_id` (partial), `(operation_id, area_id)`, `area_id` (partial WHERE NOT NULL).
RLS: `area_id NULL → can_read_operation(operation_id)` (membro real OU área com concessão); `area_id setada → is_admin() OR (user_in_area(area_id) AND area_can_reach_operation(area_id, operation_id))`. Escrita: entrega = `can_see_operation` (read-only pra área); bucket de área = área+concessão. **Invariante:** `/public` filtra `area_id IS NULL` (task de área nunca vaza).

---

### `task_assignees` — responsáveis (N:N) de uma tarefa, todos iguais

Substitui `tasks.assignee_person_id`. Sem "responsável principal" — todos iguais. A tarefa aparece na agenda de cada pessoa marcada.

| Coluna | Tipo | Notas |
|---|---|---|
| `task_id` | uuid → tasks (CASCADE) | PK composto |
| `person_id` | uuid → persons (CASCADE) | PK composto |
| `created_at` | timestamptz | default now() |

Index: `person_id`.
RLS: gated por `can_see_task(task_id)` (cobre task de entrega via operação e task de área via área). Sem policy UPDATE (junção é insert/delete).
Pessoa permitida (desde `20261203120000`): interna visível OU externa com `persons.client_id = operations.client_id` da tarefa. Policy INSERT + trigger `validate_task_assignee` (vale para admin). Substituição via RPC `replace_task_assignees(p_task_id, p_person_ids)` — SECURITY INVOKER, valida antes de apagar, atômica. Não altera `persons_scoped_select` nem `person_external_contacts`.

---

### `areas` — catálogo dinâmico de áreas (grupo de acesso) ⭐ AD-014

Substitui o enum `task_area`. Áreas criáveis/arquiváveis pela UI (admin). Seeds `cs`/`financeiro`/`juridico` (slug estável). Soft-delete via `archived_at` (nunca DELETE — FK `tasks.area_id` é RESTRICT).

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | gen_random_uuid() |
| `slug` | text UNIQUE | normalizado (lower, sem acento, kebab); seeds casam o enum antigo |
| `name` | text NOT NULL | rótulo exibido |
| `archived_at` | timestamptz | soft-delete; área arquivada não concede acesso |
| `created_at`, `created_by` | | |

RLS: `areas_admin_all` (admin CUD) + `areas_authenticated_select` (todo autenticado lê o catálogo — labels/selects).

### `area_clients` / `area_operations` — concessões de acesso ⭐ AD-014

Concedem **leitura** de uma área a um cliente inteiro (`area_clients`) e/ou a uma operação específica (`area_operations`). PK composta, FKs CASCADE. RLS admin-only (CUD+SELECT) — a leitura pela área é resolvida pelas funções `SECURITY DEFINER`, não por SELECT direto.

| `area_clients` | `area_operations` |
|---|---|
| `(area_id → areas, client_id → clients)` PK | `(area_id → areas, operation_id → operations)` PK |

Funções de acesso: `area_can_reach_operation(area_id, op_id)` (pura, não toca `tasks`), `is_area_granted(op_id)` (minhas áreas não-arquivadas alcançam op), `can_read_operation = can_see_operation OR is_area_granted`, `user_in_area(area_id)`.

---

### `profile_areas` — vínculo profile × área

Define quem (login) é de qual área. **Escopo NÃO é mais global** (AD-014): a área só vê onde tem concessão (`area_clients`/`area_operations`). Admin vê tudo sem row. Eixo de **visibilidade** (profile), separado de `task_assignees` (eixo de execução, person).

| Coluna | Tipo | Notas |
|---|---|---|
| `profile_id` | uuid → profiles (CASCADE) | PK composto |
| `area_id` | uuid → areas (CASCADE) | PK composto (era enum `task_area`, migrado em `20260610150001`) |
| `created_at` | timestamptz | default now() |
| `created_by` | uuid → profiles (SET NULL) | quem atribuiu |

Index: `profile_id`.
RLS: `pa_admin_all` (admin gere tudo) + `pa_member_select_self` (member lê só os próprios).

---

### `operation_costs` — custos ad-hoc por Operação

Itens de custo com categoria (`operation_cost_category`), recorrência mensal ou única e vigência por datas. A soma dos mensais vigentes entra na margem. Custos derivados de pessoas vêm de `allocations × persons.hourly_rate` (não materializados).

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | gen_random_uuid() |
| `operation_id` | uuid NOT NULL → operations (CASCADE) | |
| `label` | text NOT NULL | CHECK length >= 2 (descrição do custo) |
| `category` | enum `operation_cost_category` NOT NULL | comissoes, servicos_terceiros, time, infra, a_classificar |
| `amount` | numeric(12,2) | R$ fixo (`fixed_monthly` ou legado); NULL em `percent` |
| `commission_percent` | numeric(6,3) | `comissoes` modo `percent`: % sobre base com alíquota de referência (10% após virada v2) |
| `commission_mode` | enum | `percent` \| `fixed_monthly` \| NULL (legado amount sem repasse auto). Migration `20261230130000` |
| `recurrence` | enum `cost_recurrence` | `mensal` (entra na margem) ou `unica` (informativo) |
| `started_at` | date NOT NULL default current_date | |
| `ended_at` | date | nullable; CHECK >= started_at |
| `notes` | text | nullable |
| `referral_partner_id` | uuid → `referral_partners` | nullable; parceiro destinatário (categoria `comissoes`) |
| `created_at`, `updated_at` | timestamptz | |

Index: `(operation_id, recurrence)`.
RLS: `operation_costs_scoped_*` (`can_see_operation`). Auditoria: `activity_events` subject `operation_cost`.

---

### `delivery_system_settings` — flags globais do Delivery (viradas de regra)

KV interno versionado por migration. Chave `partner_commission_rules_v2`: `{ "activated_at": "<ISO UTC>" }` após RPC `activate_partner_commission_rules_v2`. Leitura usada pelo app para 10% de referência vs 6% legado. Migration `20261230130000_partner_commission_rules_v2.sql`. RLS: admin SELECT; service role ALL.

---

### `briefings` — briefing vivo 1:1 com Operation

Documento estruturado com versionamento append-only. Conteúdo vive em `briefing_versions`.

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `operation_id` | uuid NOT NULL UNIQUE → operations (CASCADE) | 1 briefing por Operation |
| `current_version_id` | uuid → briefing_versions (SET NULL) | denormalização da versão mais recente |
| `created_at`, `updated_at` | timestamptz | |

Trigger `set_briefings_updated_at` reusa função `set_updated_at`.

---

### `briefing_versions` — snapshot append-only de briefings

Cada save da action cria linha completa. RLS bloqueia UPDATE/DELETE (ausência de policy = bloqueado).

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `briefing_id` | uuid NOT NULL → briefings (CASCADE) | |
| `contexto`, `objetivos`, `escopo_incluido`, `escopo_excluido`, `premissas`, `riscos`, `stakeholders`, `observacoes` | text | 8 seções estruturadas; Zod app limita 5000 chars/campo |
| `author_id` | uuid → auth.users (SET NULL) | preserva versão se user removido |
| `created_at` | timestamptz | |

Index `idx_briefing_versions_briefing_created` em (briefing_id, created_at DESC).

RLS: SELECT + INSERT pra `authenticated`. Sem policy UPDATE/DELETE = bloqueado.

---

### `meetings` — reunião com cliente ou interna

Registro temporal ligado à Operação. Visibility própria (Inv. 05).

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `operation_id` | uuid NOT NULL → operations (CASCADE) | |
| `title` | text NOT NULL | Zod min 3 max 200 |
| `scheduled_at` | timestamptz NOT NULL default now | reunião agendada (futura ou passada) |
| `ended_at` | timestamptz | opcional; ≥ `scheduled_at` |
| `notes` | text | livre, max 5000 chars (Zod) |
| `visibility` | enum `meeting_visibility` default `interno` | interno / cliente |
| `kind` | enum `meeting_kind` default `general` | `general` \| `onboarding` |
| `granola_suggestion_text` | text | sugestão editável (import/cola) |
| `granola_captured_at` | timestamptz | opcional; quando houve captura de sugestão |
| `granola_source_ref` | text | opcional; ref externa (ex. id no Granola) |
| `google_event_id` | text | ID do evento no Google Calendar |
| `google_event_html_link` | text | link HTML do evento |
| `google_meet_link` | text | link Google Meet gerado |
| `google_calendar_sync_status` | enum | `synced` \| `pending` \| `failed` \| `skipped` |
| `google_calendar_sync_error` | text | último erro de sync (truncado) |
| `google_calendar_send_invites` | boolean default false | controla `sendUpdates` na API Google |
| `google_calendar_creator_user_id` | uuid → auth.users SET NULL | calendário do criador após primeira sync |
| `created_at`, `updated_at` | timestamptz | |

Trigger `set_meetings_updated_at` + index `idx_meetings_operation_scheduled` (operation_id, scheduled_at DESC).

---

### `meeting_agenda_items` — item de pauta

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `meeting_id` | uuid NOT NULL → meetings (CASCADE) | |
| `sort_order` | int NOT NULL default 0 | |
| `title` | text NOT NULL | |
| `notes` | text | nullable |
| `source` | text NOT NULL | `manual` \| `granola` |
| `granola_line` | text | reservado |
| `created_at`, `updated_at` | timestamptz | |

RLS: SELECT espelha `meetings` (membro ou área com concessão e meeting `cliente`); INSERT/UPDATE/DELETE exige `can_see_operation` da reunião.

---

### `meeting_agenda_next_steps` — próximo passo da reunião

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `meeting_id` | uuid NOT NULL → meetings (CASCADE) | |
| `sort_order` | int NOT NULL default 0 | |
| `description` | text NOT NULL | |
| `due_date` | date | nullable |
| `assignee_person_id` | uuid → persons (SET NULL) | responsável opcional (interno ou externo do cliente) |
| `task_id` | uuid → tasks (SET NULL) | preenchido ao “virar tarefa” |
| `created_at`, `updated_at` | timestamptz | |

RLS: mesmo padrão de `meeting_agenda_items`.

---

### `operation_risk_blockers` — risco/bloqueio de entrega (fora do SLA Dryos)

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `operation_id` | uuid NOT NULL → operations | |
| `title` | text NOT NULL | min 3 |
| `description` | text | |
| `kind` | enum `operation_risk_kind` | risk / blocker |
| `severity` | enum low/medium/high | default medium |
| `status` | enum open/mitigated/resolved | default open |
| `origin` | enum dryos/client/vendor | default dryos |
| `responsible_person_id` | uuid → persons (SET NULL) | |
| `meeting_id`, `decision_id`, `task_id` | uuid opcional | vínculos na operação |
| `created_at`, `updated_at` | timestamptz | |

Auditoria: `activity_events` subject `operation_risk_blocker`. Distinto de `sla_incidents`.

---

### `meeting_attendees` — N:N reunião × pessoa

| Coluna | Tipo | Notas |
|---|---|---|
| `meeting_id` | uuid → meetings (CASCADE) | parte do PK composto |
| `person_id` | uuid → persons (RESTRICT) | preserva histórico se pessoa arquivada |
| `created_at` | timestamptz | |

PK composto `(meeting_id, person_id)` bloqueia duplicatas.

---

### `decisions` — registro perpétuo (Inv. 02)

Standalone (operation_id NOT NULL) com FK opcional pra meeting (SET NULL).

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `operation_id` | uuid NOT NULL → operations (CASCADE) | |
| `meeting_id` | uuid → meetings (SET NULL) | opcional; apagar reunião preserva decisão |
| `agenda_item_id` | uuid → meeting_agenda_items (SET NULL) | opcional; FK exige mesmo `meeting_id` (CHECK + trigger) |
| `title` | text NOT NULL | |
| `context` | text | situação que motivou (opcional) |
| `decision` | text NOT NULL | decisão tomada em prosa |
| `visibility` | enum `decision_visibility` default `cliente` | independente da reunião (Inv. 05) |
| `decided_at` | timestamptz NOT NULL default now | |
| `created_at`, `updated_at` | timestamptz | |

Trigger `set_decisions_updated_at` + index `idx_decisions_operation_decided` (operation_id, decided_at DESC).

---

### `attachments` — ref pro Supabase Storage

Bucket `attachments` privado. Path no formato `<operation_id>/<uuid>-<filename_sanitizado>` (Inv. 11).

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `operation_id` | uuid NOT NULL → operations (CASCADE) | |
| `meeting_id` | uuid → meetings (SET NULL) | opcional; ata/slides linkados |
| `storage_path` | text NOT NULL | CHECK começa com `<operation_id>/` |
| `filename` | text NOT NULL | display name original |
| `mime_type` | text NOT NULL | |
| `size_bytes` | bigint NOT NULL | CHECK > 0 AND ≤ 10485760 (10MB) |
| `description` | text | opcional, max 500 chars (Zod) |
| `visibility` | attachment_visibility NOT NULL DEFAULT 'cliente' | controla SÓ a superfície pública; interno nunca aparece/baixa no `/public`. Regra composta: anexo `cliente` E (se meeting, meeting `cliente`) — diverge de decisions (independente) de propósito |
| `uploaded_by` | uuid → auth.users (SET NULL) | |
| `created_at`, `updated_at` | timestamptz | |

Triggers `set_attachments_updated_at`. Indexes: `idx_attachments_operation_created` (operation_id, created_at DESC); `idx_attachments_meeting_created` parcial (WHERE meeting_id IS NOT NULL).

**Storage bucket** `attachments` (privado): policies authenticated SELECT/INSERT/DELETE **escopadas por operação** (`20260611040158_rls_hardening`) — o prefixo `<operation_id>/` do path é parseado com guard de UUID (CASE; path malformado = deny-all) e gated por `can_see_operation` (membro/admin; área NÃO lê storage — AD-014). Sem UPDATE — substituir = delete + upload. DELETE direto via SQL é bloqueado pra todos pelo trigger de plataforma `storage.protect_delete` (o caminho real é a Storage API, onde a policy aplica).

Download via `/api/attachments/[id]/download` Route Handler → signed URL TTL 5min.

**Nota (comportamento deliberado, registrado em 2026-06-11):** anexo de meeting `cliente` em meeting `cliente` é **baixável mas não listado** no link público — `listPublicAttachments` filtra `meeting_id IS NULL` e nenhuma superfície pública renderiza link de anexo de meeting. Não é leak: o download exige token válido + aid + dupla visibility `cliente`. Não "redescobrir" em auditoria futura.

---

### `public_links` — token de acesso externo

Múltiplos links por Operação, revogáveis individualmente. Sem auth: quem tem o token vê. `expires_at` reservado, sem validação no MVP.

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `operation_id` | uuid NOT NULL → operations (CASCADE) | |
| `token` | uuid NOT NULL UNIQUE default gen_random_uuid() | |
| `label` | text | identificação livre (cliente, contato) |
| `last_accessed_at` | timestamptz | fire-and-forget update no GET |
| `revoked_at` | timestamptz | soft revogação |
| `expires_at` | timestamptz | reservado pra v2 |
| `created_at`, `updated_at` | timestamptz | |

Trigger `set_public_links_updated_at` + index `idx_public_links_operation_created`.

Rota pública: `/public/[token]` (fora do `(app)`, sem auth). O resolver do token (`getPublicLinkByToken`) é o ponto único de validade: null pra revogado, expirado (`expires_at`, `<` estrito) ou operação arquivada. Marcar a Operação como **cancelada** ou **arquivá-la** revoga os links ativos dela via trigger `trg_operations_revoke_links` — *concluída* não revoga (contrato entregue ainda serve o relatório). Restaurar uma Operação também revoga, na mesma transação: desarquivar sem revogar reabriria em silêncio todo token que o arquivamento tinha apagado. Download de anexo público: `/public/[token]/attachments/[aid]/download` com validação quádrupla (token válido + attachment pertence à op + attachment visibility=cliente + meeting visibility=cliente se aplicável), 404 uniforme.

---

### `sla_incidents` — incidente operacional com timestamps

SLA prometido vive em `operations.response_hours/resolution_hours`. Breach calculado em runtime via helper `src/lib/utils/sla.ts`.

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `operation_id` | uuid NOT NULL → operations (CASCADE) | |
| `title` | text NOT NULL | min 3 max 200 (Zod) |
| `description` | text | max 5000 (Zod) |
| `severity` | enum `sla_severity` default `medium` | low / medium / high |
| `status` | enum `sla_incident_status` default `open` | open / responded / resolved / cancelled |
| `opened_at` | timestamptz NOT NULL default now | |
| `responded_at` | timestamptz | exigido se status >= responded |
| `resolved_at` | timestamptz | exigido se status = resolved |
| `opened_by` | uuid → auth.users (SET NULL) | |
| `source` | enum `sla_incident_source` default `manual` | manual / mcp / ntfy |
| `problem_origin` | enum `sla_problem_origin` default `unclassified` | dryos / client / vendor / unclassified — **vendor** não conta breach SLA Dryos |
| `ntfy_topic` | text | tópico de origem (ingestão ntfy) |
| `dedupe_key` | text | chave de agrupamento (padrão: tópico) |
| `occurrence_count` | int default 1 | ocorrências agrupadas no mesmo incidente aberto |
| `last_occurrence_at` | timestamptz | última mensagem ntfy no grupo |
| `closed_via` | text | fechamento automático (ex. `ntfy:tag:resolved`) |
| `ntfy_last_message_id` | text | idempotência / rastreio ntfy |
| `created_at`, `updated_at` | timestamptz | |

### `google_calendar_connections` — OAuth Calendar (por usuário)

| Coluna | Tipo | Notas |
|---|---|---|
| `user_id` | uuid PK → auth.users CASCADE | uma linha por usuário autenticado |
| `account_email` | text NOT NULL | e-mail da conta Google conectada |
| `calendar_id` | text NOT NULL default `primary` | calendário alvo dos eventos |
| `calendar_summary` | text | nome legível do calendário |
| `access_token_ciphertext`, `refresh_token_ciphertext` | text | OAuth cifrado (VAULT_ENCRYPTION_KEY) |
| `token_expires_at` | timestamptz | refresh antes do expiry |
| `scopes` | text | escopos OAuth concedidos |
| `reconnect_required_at` | timestamptz | usuário deve reconectar OAuth (ex. órfão Google) |

RLS: `user_id = auth.uid()` (FOR ALL). Leitura de ciphertext só server-side (sync do criador via service role).

**`meetings`:** colunas `google_*` e `google_calendar_*` só mutáveis via `service_role` (trigger `trg_meetings_protect_google_calendar`); `google_calendar_creator_user_id` write-once.

### `google_calendar_orphan_events` — auditoria de eventos órfãos

Registro quando admin exclui reunião sem cancelar no Google. RLS: admin SELECT.

---

### `operation_ntfy_topics` — mapeamento tópico → operação

| Coluna | Tipo | Notas |
|---|---|---|
| `topic` | text UNIQUE | um tópico global por operação |
| `recovery_tags` | text[] | tags ntfy que fecham incidente aberto |
| `priority_severity_map` | jsonb | priority 1–5 → `sla_severity` |
| `default_problem_origin` | `sla_problem_origin` | default na abertura |

### `ntfy_unmapped_alerts` / `ntfy_message_receipts`

Fila de triagem (admin) e log idempotente (`ntfy_message_id` PK) da ingestão `POST /api/integrations/ntfy`.

CHECKs:
- `responded_at >= opened_at`
- `resolved_at >= responded_at` (se ambos NOT NULL)
- status `responded`/`resolved` requer `responded_at`
- status `resolved` requer `resolved_at`

Trigger `set_sla_incidents_updated_at` + index `idx_sla_incidents_operation_opened` (operation_id, opened_at DESC).

---

### `villains` — catálogo da marca DRYOS

7 registros canon (Manualis, Silos, Retrabalho, Lento, Achismo, Drenador, Enganador). **Inv. 06**: nunca delete, só archive — RLS **sem policy DELETE** (defense-in-depth no banco).

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `name` | text NOT NULL | "Capitão Manualis", etc |
| `slug` | text UNIQUE NOT NULL | CHECK regex `^[a-z0-9-]+$`, length 2-60 |
| `quote` | text NOT NULL | Frase típica (1ª pessoa) |
| `description` | text NOT NULL | Narrativa curta (Zod 10-500 chars) |
| `icon_name` | text NOT NULL | Lucide component name; map em `villain-icons.ts` (20 opções) |
| `pill_variant` | text NOT NULL | CHECK IN ('neutral','oak','sage','ok','warning','critical') |
| `display_order` | int NOT NULL UNIQUE | 1-7 no seed; até 99 permitido |
| `archived_at` | timestamptz | soft delete via Inv. 06 |
| `created_at`, `updated_at` | timestamptz | |

Trigger `set_villains_updated_at` + 2 indexes (display_order asc + parcial archived_at IS NULL).

Seed inline na migration via `ON CONFLICT (slug) DO NOTHING` (idempotente).

RLS policies: SELECT + INSERT + UPDATE pra authenticated. **Sem DELETE.**

---

### `operation_villains` — M:N entre Operação e Vilão

Relação produzida pelo Diagnóstico (futura feature) ou atribuição manual via UI. **Inv. 07**: `initial_severity` write-once via trigger. **Inv. 08** parcial: `progress_pct` capped 0-100.

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `operation_id` | uuid NOT NULL → operations (CASCADE) | |
| `villain_id` | uuid NOT NULL → villains (RESTRICT) | preserva histórico mesmo se vilão for archived |
| `initial_severity` | enum `severity_level` NOT NULL | low/medium/high/critical — write-once via trigger |
| `progress_pct` | int NOT NULL default 0 | CHECK 0..100 |
| `evidence` | text | CHECK length ≤ 1000 |
| `created_at`, `updated_at` | timestamptz | |

UNIQUE(operation_id, villain_id) — vilão não duplica na Op.

Trigger `lock_operation_villain_initial_severity` BEFORE UPDATE rejeita mudança em `initial_severity` com `RAISE EXCEPTION ... ERRCODE = 'check_violation'`.

Index `idx_operation_villains_operation_created` (operation_id, created_at DESC).

`progress_pct` é **derivado** a partir de `quick_win_impacts` (trigger `sync_operation_villain_progress`); edit manual removido na UI.

---

### `operation_villain_narratives` — narrativa mensal por vilão da Operação

Texto narrativo do progresso de um vilão naquela Operação em um mês específico. Editável pelo time interno; lido no link público pra montar o "relatório premium" do mês. Versionado por mês — relatório de Maio pode ter narrativa diferente do de Junho pro mesmo vilão.

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `operation_id` | uuid NOT NULL → operations (CASCADE) | |
| `villain_id` | uuid NOT NULL → villains (RESTRICT) | |
| `period_yyyymm` | text NOT NULL | CHECK regex `^\d{4}-(0[1-9]\|1[0-2])$` |
| `narrative_text` | text NOT NULL | CHECK `length(trim()) >= 20` |
| `created_at`, `updated_at` | timestamptz | trigger `trg_ovn_updated_at` |

UNIQUE(operation_id, villain_id, period_yyyymm) — 1 narrativa por op×vilão×mês. Upsert via `ON CONFLICT`.

Index `idx_ovn_op_period` (operation_id, period_yyyymm) — read do relatório por período.

RLS `ovn_authenticated_full` (Inv. 12); leitura pública via `createAdmin` server-side em `listVillainNarratives`.

---

### `service_products` — catálogo de produtos comerciais DRYOS

Ofertas canônicas alinhadas ao repo **dryos-conteudo** (`funcionarios_digitais`, `automacoes`, `dryos_os`, `studio` + 6 categorias Studio). O seed legado Core/Spark/Studio/Evergreen (`20260519160001`) é **arquivado por slug explícito** na migration `20261107013000_catalog_conteudo_v2`; itens custom/desconhecidos não são tocados. Referenciado opcionalmente por Frentes via `frentes.product_id`. Archive-only via `archived_at` (Frente que aponta pra produto arquivado continua válida; select de novas Frentes filtra ativos).

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `name` | text NOT NULL | CHECK `length(trim()) >= 2` |
| `slug` | text NOT NULL UNIQUE | CHECK regex `^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$` (URL-safe kebab-case) |
| `description` | text | opcional, livre |
| `default_cycle_type` | enum `frente_cycle_type` | nullable; sugestão de ciclo ao usar este produto na Frente |
| `catalog_group` | enum `catalog_offer_group` | nullable; grupo comercial (FD, Automações, DRYOS OS, Revenue, Studio) |
| `catalog_kind` | enum `catalog_offer_kind` | `product` / `plan` / `studio_category`; default `product` |
| `sort_order` | smallint NOT NULL default 0 | ordem dentro do grupo na UI |
| `content_ref` | text | path relativo no dryos-conteudo (referência, sem preço) |
| `archived_at` | timestamptz | soft delete |
| `created_at`, `updated_at` | timestamptz | trigger updated_at |

Index `idx_service_products_slug` (UNIQUE) + `idx_service_products_archived_active` parcial em `(name)` WHERE archived_at IS NULL.

RLS `service_products_authenticated_full` (Inv. 12); mutações via Server Actions admin-only.

**FK relacionada**: `frentes.product_id uuid` nullable → `service_products(id)` ON DELETE SET NULL.

---

### `quick_win_catalog` — catálogo de tipos de Quick Win

21 tipos canônicos cobrindo 7 vilões (3 cada) seedados na migration. Cada tipo tem vilão sugerido (opcional) e impacto sugerido (1-100, opcional). Admin gerencia em `/catalog/quick-wins`. Quando QW é criada numa Operação, usuário pode escolher tipo do catálogo que pré-preenche título/descrição e adiciona impacto sugerido (se vilão está na Op). Sem rastreabilidade de origem na QW criada (v2).

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `title` | text NOT NULL | CHECK `length(trim()) BETWEEN 3 AND 120` |
| `description` | text | opcional, livre |
| `suggested_villain_id` | uuid → villains (SET NULL) | nullable; vilão tipicamente atacado |
| `default_impact_pct` | smallint | nullable; CHECK 1-100 quando preenchido |
| `archived_at` | timestamptz | soft delete |
| `created_at`, `updated_at` | timestamptz | trigger updated_at |

UNIQUE expression index `idx_qwc_title_unique_ci` em `lower(trim(title))` evita duplicatas case-insensitive.

Index `idx_qwc_archived_active` parcial em `(title)` WHERE archived_at IS NULL.

RLS `qwc_authenticated_full` (Inv. 12); mutações via Server Actions admin-only.

---

### `diagnostics` — diagnóstico de gestão e maturidade precede a Operação

Histórico por cliente permitido (reavaliações no tempo). Questionário de 13 dimensões e 61 perguntas, pontuação 1-5, sinais de alerta e plano de ação. Suporta rascunho (`status = 'draft'`) e finalizado (`status = 'completed'`).

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | gen_random_uuid() |
| `client_id` | uuid NOT NULL → clients (CASCADE) | histórico por cliente (sem UNIQUE) |
| `form_type` | text NOT NULL default 'estruturacao_processos' | tipo/modelo do diagnóstico |
| `status` | text NOT NULL default 'completed' | CHECK in ('draft', 'completed') |
| `version` | int NOT NULL default 1 | versão do questionário |
| `notes` | text | nullable; notas ou síntese livre (CHECK length 10-10000 se preenchido) |
| `recommended_product` | enum `product_recommendation` | core/spark/studio nullable |
| `conducted_at` | date | data de condução |
| `profile_data` | jsonb NOT NULL default '{}' | respondente, cargo, setor, porte, faturamento, dores, objetivos |
| `answers` | jsonb NOT NULL default '{}' | mapa de respostas das 61 perguntas |
| `na_answers` | jsonb NOT NULL default '{}' | mapa de perguntas marcadas como N/A |
| `computed_scores` | jsonb NOT NULL default '{}' | índice geral (0-100), nível (1-5), notas das 13 dimensões |
| `flags` | jsonb NOT NULL default '[]' | sinais de alerta detectados (alta/média severidade) |
| `action_plan` | jsonb NOT NULL default '{}' | plano de ação em 3 horizontes (qw 30d, d90, m12) |
| `created_at`, `updated_at` | timestamptz | trigger updated_at |

Index `idx_diagnostics_client_conducted` em `(client_id, conducted_at DESC, created_at DESC)`.
`operations.diagnostic_id` FK SET NULL liga Op opcionalmente ao diagnóstico do cliente.

---

### `quick_wins` — unidade de avanço (PRD §04)

Vinculado a Operação (CASCADE) e opcionalmente a Frente (SET NULL). Executor FK auth.users (SET NULL).

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `operation_id` | uuid NOT NULL → operations (CASCADE) | |
| `frente_id` | uuid → frentes (SET NULL) | opcional |
| `executor_id` | uuid → auth.users (SET NULL) | quem registrou |
| `title` | text NOT NULL | CHECK length 3-200 |
| `description` | text | CHECK length ≤ 5000 |
| `happened_at` | date NOT NULL default current_date | |
| `created_at`, `updated_at` | timestamptz | |

Index `idx_quick_wins_operation_happened` (operation_id, happened_at DESC).

---

### `quick_win_impacts` — M:N QW × operation_villain (Inv. 08)

Soma de `impact_pct` por `operation_villain_id` capped 100% via **trigger BEFORE INSERT/UPDATE**. Trigger **AFTER** sincroniza `operation_villains.progress_pct = SUM(impact_pct)`.

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `quick_win_id` | uuid NOT NULL → quick_wins (CASCADE) | |
| `operation_villain_id` | uuid NOT NULL → operation_villains (CASCADE) | |
| `impact_pct` | int NOT NULL | CHECK 1-100 |
| `created_at` | timestamptz | |

UNIQUE(quick_win_id, operation_villain_id) — sem duplicata. Index parcial em operation_villain_id pra perf da soma.

Trigger `validate_quick_win_impact_sum` (BEFORE INSERT/UPDATE) rejeita com `check_violation` se sum > 100. Mensagem inclui "Inv. 08".

Trigger `sync_operation_villain_progress` (AFTER INSERT/UPDATE/DELETE) recalcula progress_pct do `operation_villain` afetado.

---

### `profiles` — papel do usuário autenticado (Inv. 14)

1:1 com `auth.users` via PK = FK. Diferencia admin de member dentro do app. Visualizador externo é coberto por `/public/[token]` (sem auth).

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK → auth.users (CASCADE) | |
| `role` | enum `user_role` NOT NULL default 'member' | admin / member |
| `name` | text | nullable; display name livre |
| `person_id` | uuid → persons (SET NULL) | nullable; liga o login à Pessoa interna. Fonte da verdade pra "Minhas Tasks" (`minhas-tasks` #). Index parcial `idx_profiles_person_id WHERE person_id IS NOT NULL`. |
| `created_at`, `updated_at` | timestamptz | |

Trigger `create_profile_for_new_user` (AFTER INSERT em auth.users, SECURITY DEFINER) cria profile automático com role='member' em cada signup. Backfill na migration cobriu users existentes; seed `rafaelemeth@gmail.com` virou admin. O vínculo `person_id` recebeu backfill por match de email (auth.user × Pessoa interna não-arquivada) na migration `20260529160001_profile_person_link`.

RLS (refinado por `operation-members`, #80):
- SELECT (`profiles_scoped_select`): admin vê todos; member vê **si mesmo + colegas que compartilham uma Operação** (via `operation_members`). Não é mais "todos veem todos".
- UPDATE só admin (`profiles_admin_update`: `USING` / `WITH CHECK` = `public.is_admin()`. Não usar subquery `SELECT ... FROM profiles` na policy — recursão RLS com `profiles_scoped_select`.)
- INSERT bloqueado pra authenticated (só via trigger SECURITY DEFINER)
- DELETE bloqueado (sem policy)

**Gate na aplicação:** helpers `requireAdmin` (server redirect) e `requireAdminAction` (ActionResult). Actions destrutivas (archive×4, delete×7, villain catalog×3, revokePublicLink, setUserRole) chamam `requireAdminAction`. UI esconde botões destrutivos e info comercial (MRR/recorrência) pra member.

---

### `profile_agent_tokens` — token estático MCP (troca por JWT curto)

Segredos de conector remoto (prefixo `mcp_agt_`, exibido **uma vez** no `/admin`). Armazenamento: fingerprint SHA-256 (32 hex) para lookup + `crypt(..., gen_salt('bf'))` para o segredo; sem coluna de plaintext.

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `profile_id` | uuid NOT NULL → profiles | dono = `auth.users.id` |
| `name` | text NOT NULL | rótulo (1–120) |
| `token_fingerprint` | text NOT NULL | unique parcial quando ativo |
| `token_hash` | text NOT NULL | bcrypt |
| `scopes` | `mcp_agent_token_scope[]` | `read` / `write` |
| `created_at`, `last_used_at` | timestamptz | |
| `expires_at` | timestamptz NOT NULL | > created_at (CHECK) |
| `revoked_at` | timestamptz | revogação admin |
| `created_by` | uuid → profiles | quem criou |

RLS: SELECT `is_admin()` OU `profile_id = auth.uid()`. **Sem** INSERT/UPDATE direto — `create_mcp_agent_token` / `revoke_mcp_agent_token` (authenticated, SECURITY DEFINER, gate `is_admin()`). **`verify_mcp_agent_token`** (service_role): valida plaintext, checa `auth.users` existente e não banido (`banned_until`), atualiza `last_used_at`; usada só no servidor ao trocar token por JWT.

---

### `mcp_idempotent_responses` — cache de resposta por idempotency (MCP writes)

Chave composta `(profile_id, scope, idempotency_key)`; `result` jsonb. Preenchido pelo app com **service role** após escrita MCP bem-sucedida (evita duplicar `create_task` / etc. em retries).

RLS habilitado **sem** policy para `authenticated` — invisível ao cliente; service_role bypassa.

---

### `operation_members` — vínculo member × Operação (Inv. scope, #80)

Define **quem (member) vê qual Operação**. Admin vê tudo sem precisar de row aqui. Base do gating de visibilidade por Operação que cascateia pra todas as tabelas-filhas.

| Coluna | Tipo | Notas |
|---|---|---|
| `profile_id` | uuid → profiles (CASCADE) | parte da PK composta |
| `operation_id` | uuid → operations (CASCADE) | parte da PK composta |
| `created_at` | timestamptz default now() | |
| `created_by` | uuid → profiles (SET NULL) | admin que atribuiu |

PK composta `(profile_id, operation_id)`. Index reverso `idx_operation_members_operation_id`.

**Helpers SQL (SECURITY DEFINER, STABLE):**
- `is_admin()` → `profiles.role='admin'` do `auth.uid()`.
- `can_see_operation(op_id uuid)` → `is_admin() OR EXISTS(operation_members WHERE profile_id=auth.uid() AND operation_id=op_id)`. **Base de toda RLS de visibilidade.**

RLS:
- `om_admin_all` (ALL): admin lê/escreve tudo.
- `om_member_select_self` (SELECT): member vê só rows que mencionam ele.
- INSERT/DELETE de vínculo só por admin (via `addOperationMemberAction`/`removeOperationMemberAction`, gated por `requireAdminAction`).

**Cascata:** tabelas com `operation_id` usam `can_see_operation(operation_id)`; `allocations`/`tasks` via JOIN com `frentes`; `clients`/`persons`/`diagnostics` via EXISTS em operações visíveis. Catálogos globais (`villains`, `service_products`, `quick_win_catalog`) ficam abertos a `authenticated`. UI admin em `/operations/[id]/settings/members`.

---

### `notifications_log` — audit + dedup de notificações outbound (#90)

Registra cada disparo (sucesso ou falha) pra webhook n8n (por Operação ou global — ver abaixo). Dedup: um envio aceito (`response_status` 2xx) por evento e item em cada dia civil de São Paulo. Falha é tentada de novo na próxima execução do cron; o disparo imediato de SLA não tenta se houve falha nos últimos 30 min. O resumo diário (`daily_digest`) usa `operation_id` NULL e `subject_kind` `daily_digest`.

| Coluna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `operation_id` | uuid → operations (CASCADE), **nullable** | NULL só quando `event_type = 'daily_digest'` |
| `event_type` | text NOT NULL | CHECK inclui WhatsApp Zernio: `whatsapp_task_assigned`, `whatsapp_task_charge`, `whatsapp_task_overdue_summary` + `frente_stale`, `sla_breach`, `daily_digest` |
| `subject_kind` | text NOT NULL | CHECK inclui `task`, `person` (resumo atrasadas) + `frente`, `sla_incident`, `daily_digest` |
| `subject_id` | uuid NOT NULL | id da Frente ou do incidente |
| `sent_at` | timestamptz default now() | |
| `payload` | jsonb NOT NULL | snapshot do JSON enviado (payload v1) |
| `response_status` | int | HTTP status (200 ok, 0 timeout/rede) |

Index dedup: `(operation_id, event_type, subject_id, sent_at DESC)`.

**RLS:**
- SELECT: admin-only via `is_admin()`.
- INSERT: admin-only via policy (Server Actions); cron usa `createAdmin()` (service-role bypassa RLS).
- Member não vê — notificações são internas.

**Webhooks:** `operations.notification_webhook_url` por Operação. Variável de ambiente **`NOTIFICATION_WEBHOOK_URL`** (server-only) é fallback para `frente_stale` e `sla_breach` quando a Operação não tem URL; é **obrigatória** para o resumo diário agregado (`daily_digest`) no cron `/api/cron/notifications`. Destino validado por `checkWebhookUrl` no `dispatch` — só `https`, porta 443, host público, `fetch` sem redirect.

**Dispatcher:** `src/lib/notifications/dispatcher.ts` POSTa + loga aqui em uma transação lógica (POST → registra status). Timeout 10s. Nunca lança — notificação não pode quebrar fluxo principal.

---

## Funções de arquivamento (migration `20260830023102`)

Oito funções `SECURITY INVOKER` + 1 trigger. Todas com `SET search_path = public`,
`is_admin()` interno, `REVOKE EXECUTE … FROM PUBLIC, anon` + `GRANT … TO authenticated`.

| Função | Papel |
|---|---|
| `archive_operation_cascade(uuid)` | arquiva Operação + Frentes + fecha alocações abertas. Exige status terminal (`23514`) |
| `archive_client_cascade(uuid)` | arquiva Cliente cascateando em cada Operação; aborta a transação se alguma não estiver encerrada |
| `archive_frente_cascade(uuid)` | arquiva Frente + fecha alocações abertas dela |
| `restore_operation(uuid)` | revoga `public_links` **antes** de desarquivar; exige Cliente não arquivado (`P0003`) |
| `restore_frente(uuid)` | desarquiva; exige Operação não arquivada (`P0003`) |
| `archive_operation_impact(uuid)` | contagem do que a cascata vai alterar (alimenta a confirmação) |
| `archive_client_impact(uuid)` | idem, no nível do Cliente |
| `tg_revoke_links_on_terminal()` | trigger: revoga `public_links` ao cancelar **ou** arquivar |

⚠️ **O guard `is_admin()` interno não é redundante com `requireAdminAction`.** A RLS de
UPDATE em `operations`/`frentes`/`allocations` é `can_see_operation`, ou seja qualquer
membro passa — sem o guard, `/rest/v1/rpc/` contorna a Server Action. As duas funções de
impacto **não podem virar `SECURITY DEFINER`**: viveriam como oráculo de contagem
cross-tenant.

⚠️ **`archived_at` de `clients`/`operations`/`frentes` só se escreve por estas funções.**
`update({ archived_at })` direto é bug: pula a cascata, o guard de status e o trigger.

## Enums

| Enum | Valores |
|---|---|
| `catalog_offer_group` | funcionarios_digitais, automacoes, dryos_os, revenue, studio |
| `product_line` | core, spark, studio (legado em `operations`) |
| `frente_cycle_type` | a, b, c, d, e |
| `frente_domain` | infra, dados_analiticos, dados_tecnicos |
| `operation_status` | em_construcao, em_operacao, janela_critica, concluida, cancelada, arquivada (legado) |
| `frente_phase` | descoberta, execucao, entrega, encerrada |
| `person_kind` | internal, external |
| `allocation_role` | responsavel, executor, aprovador, plantao |
| `recurrence` | mensal, trimestral, anual, unica |
| `meeting_visibility` | interno, cliente |
| `decision_visibility` | interno, cliente |
| `sla_severity` | low, medium, high |
| `sla_incident_status` | open, responded, resolved, cancelled |
| `severity_level` | low, medium, high, critical |
| `product_recommendation` | core, spark, studio |
| `user_role` | admin, member, partner |
| `task_status` | todo, doing, blocked, done |
| `client_contract_status` | rascunho, em_teste, vigente, encerrada |

> Enum `task_area` **removido** em `20260610150001` — virou a tabela `areas` (FK `area_id`).
| `cost_recurrence` | mensal, unica |

---

## Próximas tabelas planejadas (roadmap)

- `villains` — catálogo de marca (seed 7 records); sem 04
- `quick_win_catalog` — tipos pré-definidos com pesos sugeridos; v2 (deferida)
- `credentials` — refs Bitwarden; v2 (adiada per AD-009)
- `notifications` — Discord webhook events; sem 05
- `form_templates` — refs Tally; sem 05

---

## Migrations aplicadas

| Timestamp | Nome | Aplicada em |
|---|---|---|
| 20260515000001 | initial_schema | 2026-05-15 (via MCP, AD-007) |
| 20260517125711 | briefing_vivo | 2026-05-17 (via MCP) |
| 20260517163210 | meetings_decisions | 2026-05-17 (via MCP) |
| 20260517174018 | attachments | 2026-05-17 (via MCP) |
| 20260517182352 | public_links | 2026-05-17 (via MCP) |
| 20260517184006 | idx_frentes_actionable_status_since | 2026-05-17 (via MCP) |
| 20260517194119 | sla | 2026-05-17 (via MCP) |
| 20260517200953 | villains_catalog | 2026-05-17 (via MCP) |
| 20260517203345 | operation_villains | 2026-05-17 (via MCP) |
| 20260517205902 | diagnostico_quickwins | 2026-05-17 (via MCP) |
| 20260517225505 | profiles | 2026-05-17 (via MCP) |
| 20260518000001 | tasks | 2026-05-18 (via MCP) |
| 20260518010001 | clients_enrich | 2026-05-18 (via MCP) |
| 20260518020001 | operation_costs | 2026-05-18 (via MCP) |
| 20260518030001 | salary_based_costs | 2026-05-18 (via MCP) |
| 20260518030002 | allocation_monthly_cost | 2026-05-18 (via MCP) |
| 20260518040001 | operation_villain_narratives | 2026-05-19 (via MCP) |
| 20260519160001 | service_products | 2026-05-19 (via MCP) |
| 20260520170001 | quick_win_catalog | 2026-05-20 (via MCP) |
| 20260603191700 | tasks_add_start_date | 2026-06-03 (via MCP) |
| 20260610120000 | task_assignees | 2026-06-10 (via MCP) — N:N responsáveis, dropa `tasks.assignee_person_id` |
| 20260610130000 | task_subtasks | 2026-06-10 (via MCP) — `tasks.parent_task_id` self-FK + trigger `enforce_task_parent` |
| 20260610140000 | task_areas_scope | 2026-06-10 (via MCP) — enum `task_area`, tabela `profile_areas`, função `can_see_area` |
| 20260610140001 | tasks_area_operation | 2026-06-10 (via MCP) — `tasks.area`/`operation_id`, `frente_id` nullable, XOR, RLS por área, `can_see_task` |
| 20260610150000 | areas_table | 2026-06-10 (via MCP, AD-014) — tabelas `areas`+`area_clients`+`area_operations`, RLS, seeds cs/fin/jur |
| 20260610150001 | areas_enum_to_fk | 2026-06-10 (via MCP, AD-014) — enum `task_area`→FK `area_id` em tasks/profile_areas; funções `area_can_reach_operation`/`is_area_granted`/`user_in_area`; `can_read_operation`/`can_see_task` reescritas; drop `task_area` |
| 20260610150002 | area_grants_rls | 2026-06-10 (via MCP, AD-014) — SELECT de ~12 tabelas operation-scoped ampliado p/ leitura por concessão; decisions/meetings só `cliente` pra área |
| 20260611040158 | rls_hardening | 2026-06-11 (via MCP, AD-015, issue #127) — storage policies escopadas por operação; catálogos escrita `is_admin()` + DELETE sem policy; `SET search_path` em 6 funções; `rls_auto_enable`/`ensure_rls` versionados; REVOKE anon/PUBLIC + `ALTER DEFAULT PRIVILEGES` |
| 20260611130334 | attachment_visibility | 2026-06-11 (via MCP, AD-016, issue #129) — enum `attachment_visibility` + `attachments.visibility` default `cliente` (controle da superfície pública) |
| 20260611155226 | hot_fk_indexes | 2026-06-11 (via MCP, AD-017, issue #131) — índices nos 5 FKs quentes (`frentes.operation_id`, `allocations.frente_id`/`person_id`, `operations.client_id`, `persons.client_id`); FKs frios (`created_by` etc.) deliberadamente sem índice |
| 20261106123000 | client_contracts | repo — bucket `contracts`, tabela `client_contracts`, RLS admin |
| 20261106123100 | activity_client_contracts | repo — `activity_subject_type` + `client_contract`; triggers no feed |
| 20261106124000 | meeting_agenda_granola | repo — pauta/próximos passos; colunas Granola em `meetings`; `decisions.agenda_item_id` |
| 20261106124500 | activity_profile_subject | repo — enum `activity_subject_type` + valor `profile`; `can_read_activity_subject` para audit de perfil (só admin) |
| 20261106210000 | profiles_admin_update_no_recursion | repo — `profiles_admin_update` usa `is_admin()` para evitar recursão RLS com `profiles_scoped_select` |
| 20261106220000 | mcp_agent_tokens | repo — `profile_agent_tokens`, enum `mcp_agent_token_scope`, RPCs create/revoke/verify (verify service_role) |
| 20261106220100 | mcp_idempotent_calls | repo — `mcp_idempotent_responses` (cache idempotency MCP; só service_role) |
| 20261106220200 | verify_mcp_agent_token_auth_user | repo — `verify_mcp_agent_token` recusa `auth.users` inexistente ou banido |
| 20261107013000 | catalog_conteudo_v2 | repo — enums `catalog_offer_*`, colunas em `service_products`, seed dryos-conteudo, arquivo slugs legado |
| 20261107040000 | client_contracts_implementation_fee | repo — coluna `implementation_fee` opcional |
| 20261107050000 | client_contracts_billing_semantics | repo — `first_billing_date`, `implementation_fee_paid` |
| 20261107060000 | client_contracts_metadata_only | repo — contrato sem arquivo (storage NULL) |
| 20261129155900 | add_partner_role | repo — enum `user_role` + valor `partner` (transação separada, evita 55P04) |
| 20261129160000 | referral_partners_portal | repo — portal `/parceiro`, RPC `partner_portal_snapshot` (requer `add_partner_role`) |
| 20261129180000 | partner_portal_snapshot_admin | repo — legado PR #230: `_partner_portal_snapshot_impl` (supersedida por 30120* e 30140000) |
| 20261130120000 | client_charge_disbursements | repo — despesas do recebimento; comissão → parceiro |
| 20261130120100 | partner_portal_charge_disbursements | repo — RPC snapshot prioriza recebimento; `source_charge_disbursement_id` anti-duplicação |
| 20261130120200 | partner_commission_payment_day | repo — `commission_payment_day`, vencimento mês seguinte, `nextPayment` no portal |
| 20261130130000 | company_payables | repo — contas a pagar internas Dryos + due_date em disbursements |
| 20261130140000 | partner_portal_snapshot_reconcile | repo — reaplica RPC canônico pós-29180000; drop `_partner_portal_snapshot_impl` |
| 20261130210000 | ccd_operation_cost_id | repo — idempotência comissão por `operation_cost_id` |
| 20261130220000 | client_contracts_operation_id | repo — vínculo contrato → operação; cobranças e repoint |
| 20261203120000 | external_task_assignees | repo, NÃO aplicada — externo do mesmo cliente como responsável; trigger cross-client; RPC atômica `replace_task_assignees` |

### `referral_partners` / `partner_referrals` / `partner_commission_payouts`

Parceiros indicadores com login opcional (`profiles.role=partner` + `profile_id`). Coluna opcional `commission_payment_day` (1–30 na UI/MCP; DB aceita até 31 em meses longos): vencimento da comissão = esse dia no **mês seguinte** ao fato gerador (mês do `paid_at` da cobrança nas despesas de recebimento; mês de competência no legado MRR/CAC). RPC expõe `dueDate` por linha pendente e `nextPayment` (data mais próxima + total na data). Indicações por cliente; comissão no **recebimento do cliente** (`client_charge_disbursements`) é a fonte principal no portal; pagamento manual em `partner_commission_payouts` só ajustes (`source_charge_disbursement_id` nulo). Prévia admin: `partner_portal_snapshot_for_admin`. Migrations: `20261129155900_add_partner_role.sql`, `20261129160000_referral_partners_portal.sql`, `20261130120000_*`, `20261130120100_*`, `20261130120200_partner_commission_payment_day.sql`, `20261130140000_partner_portal_snapshot_reconcile.sql` (se `20261129180000` foi aplicada isoladamente).

Seeds dev (não-permanentes):
- `supabase/seed/dev_demo.sql` — 3 Clientes + 3 Operações + 3 Frentes + 2 Pessoas + 3 Alocações
