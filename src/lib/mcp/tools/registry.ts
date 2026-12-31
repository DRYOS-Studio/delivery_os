import { applyZodInputSchemas } from "@/lib/mcp/tool-args/bindings";
import type { McpAccess, McpToolDefinition } from "@/lib/mcp/tools/registry-types";

export type { McpAccess, McpToolDefinition } from "@/lib/mcp/tools/registry-types";

const idem = { idempotency_key: { type: "string", description: "Chave 8–200 chars (cache MCP)." } };

const BASE_MCP_TOOL_DEFINITIONS: McpToolDefinition[] = [
  {
    name: "list_operations",
    access: "read",
    description: "Lista operações visíveis (RLS). Filtro client_id opcional.",
    inputSchema: {
      type: "object",
      properties: { client_id: { type: "string" }, limit: { type: "number" } },
    },
  },
  {
    name: "get_operation",
    access: "read",
    description: "Detalhe de operação.",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" } },
      required: ["operation_id"],
    },
  },
  {
    name: "create_operation",
    access: "admin",
    idempotent: true,
    description: "Cria operação (admin). Campos = operationSchema UI.",
    inputSchema: { type: "object", properties: { ...idem } },
  },
  {
    name: "update_operation",
    access: "admin",
    idempotent: true,
    description:
      "Atualiza operação (admin). Alíquota de imposto não é alterada aqui — use update_operation_tax_rate.",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" }, ...idem },
      required: ["operation_id"],
    },
  },
  {
    name: "update_operation_tax_rate",
    access: "admin",
    idempotent: true,
    description:
      "Define alíquota de imposto (%) sobre o MRR da operação. Único caminho MCP para imposto.",
    inputSchema: {
      type: "object",
      properties: {
        operation_id: { type: "string" },
        tax_rate_pct: { type: ["number", "null"] },
      },
      required: ["operation_id"],
    },
  },
  {
    name: "archive_operation",
    access: "admin",
    idempotent: true,
    description: "Arquiva operação (status terminal + cascata). Exige confirm: true.",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" }, confirm: { type: "boolean" }, ...idem },
      required: ["operation_id", "confirm"],
    },
  },
  {
    name: "list_operation_members",
    access: "read",
    description: "Membros com acesso à operação.",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" } },
      required: ["operation_id"],
    },
  },
  {
    name: "add_operation_member",
    access: "admin",
    idempotent: true,
    description: "Vincula membro à operação (admin).",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" }, profile_id: { type: "string" }, ...idem },
      required: ["operation_id", "profile_id"],
    },
  },
  {
    name: "remove_operation_member",
    access: "admin",
    idempotent: true,
    description: "Remove membro da operação (admin).",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" }, profile_id: { type: "string" }, ...idem },
      required: ["operation_id", "profile_id"],
    },
  },
  {
    name: "list_clients",
    access: "read",
    description: "Lista clientes visíveis (RLS), com custom_fields quando houver.",
    inputSchema: {
      type: "object",
      properties: {
        include_archived: { type: "boolean" },
        journey_status: { type: "string" },
        limit: { type: "number" },
        offset: { type: "number" },
      },
    },
  },
  {
    name: "get_client",
    access: "read",
    description: "Detalhe de cliente, com custom_fields.",
    inputSchema: {
      type: "object",
      properties: { client_id: { type: "string" } },
      required: ["client_id"],
    },
  },
  {
    name: "get_client_financial_summary",
    access: "read",
    description:
      "Resumo financeiro consolidado do cliente: MRR, custo, margem, CAC, tempo de casa, contrato×MRR, ltv_received (cobranças pagas), receivable_pending (em aberto) e ltv_cac_ratio quando houver CAC.",
    inputSchema: {
      type: "object",
      properties: { client_id: { type: "string" } },
      required: ["client_id"],
    },
  },
  {
    name: "create_client",
    access: "admin",
    idempotent: true,
    description: "Cria cliente (admin). Campos = formulário /clients.",
    inputSchema: { type: "object", properties: { ...idem } },
  },
  {
    name: "update_client",
    access: "admin",
    idempotent: true,
    description: "Atualiza cliente (admin).",
    inputSchema: {
      type: "object",
      properties: { client_id: { type: "string" }, ...idem },
      required: ["client_id"],
    },
  },
  {
    name: "list_client_custom_field_definitions",
    access: "read",
    description:
      "Lista definições de campos personalizados do cliente. include_archived só admin.",
    inputSchema: {
      type: "object",
      properties: { include_archived: { type: "boolean" } },
    },
  },
  {
    name: "create_client_custom_field_definition",
    access: "admin",
    idempotent: true,
    description: "Cria definição de campo personalizado (admin). key e tipo imutáveis depois.",
    inputSchema: { type: "object", properties: { ...idem } },
  },
  {
    name: "update_client_custom_field_definition",
    access: "admin",
    idempotent: true,
    description: "Atualiza label, opções, ordem e flags (admin). Não altera key/tipo.",
    inputSchema: {
      type: "object",
      properties: { field_definition_id: { type: "string" }, ...idem },
      required: ["field_definition_id"],
    },
  },
  {
    name: "archive_client_custom_field_definition",
    access: "admin",
    idempotent: true,
    description: "Arquiva ou restaura definição de campo (admin).",
    inputSchema: {
      type: "object",
      properties: {
        field_definition_id: { type: "string" },
        archived: { type: "boolean" },
        ...idem,
      },
      required: ["field_definition_id"],
    },
  },
  {
    name: "set_client_custom_field_values",
    access: "admin",
    idempotent: true,
    description:
      "Grava valores parciais (custom_fields por chave). Não apaga chaves omitidas.",
    inputSchema: {
      type: "object",
      properties: {
        client_id: { type: "string" },
        custom_fields: { type: "object" },
        ...idem,
      },
      required: ["client_id", "custom_fields"],
    },
  },
  {
    name: "update_client_journey_status",
    access: "admin",
    idempotent: true,
    description:
      "Atualiza journey_status do cliente (jornada comercial). Valores: em_cadastro, onboarding_pendente, onboarding_agendado, em_implantacao, ativo, pausado, encerrado.",
    inputSchema: {
      type: "object",
      properties: {
        client_id: { type: "string" },
        journey_status: { type: "string" },
        ...idem,
      },
      required: ["client_id", "journey_status"],
    },
  },
  {
    name: "archive_client",
    access: "admin",
    idempotent: true,
    description: "Arquiva cliente (cascata). confirm: true.",
    inputSchema: {
      type: "object",
      properties: { client_id: { type: "string" }, confirm: { type: "boolean" }, ...idem },
      required: ["client_id", "confirm"],
    },
  },
  {
    name: "restore_client",
    access: "admin",
    idempotent: true,
    description: "Restaura cliente arquivado (admin).",
    inputSchema: {
      type: "object",
      properties: { client_id: { type: "string" }, ...idem },
      required: ["client_id"],
    },
  },
  {
    name: "create_client_registration_invitation",
    access: "admin",
    idempotent: true,
    description:
      "Cria convite de autocadastro (nome + telefone) e retorna registration_url.",
    inputSchema: { type: "object", properties: { ...idem } },
  },
  {
    name: "list_client_registration_invitations",
    access: "admin",
    description: "Lista convites de autocadastro (admin).",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string" },
        limit: { type: "number" },
        offset: { type: "number" },
      },
    },
  },
  {
    name: "get_client_registration_submission",
    access: "admin",
    description: "Lê convite + payload submetido (admin).",
    inputSchema: {
      type: "object",
      properties: { invitation_id: { type: "string" } },
      required: ["invitation_id"],
    },
  },
  {
    name: "approve_client_registration_invitation",
    access: "admin",
    idempotent: true,
    description: "Aprova submissão e cria registro em clients + softwares.",
    inputSchema: {
      type: "object",
      properties: { invitation_id: { type: "string" }, ...idem },
      required: ["invitation_id"],
    },
  },
  {
    name: "get_client_intake_status",
    access: "admin",
    description:
      "Estado da entrada do cliente (trava de contrato, etapa, contratos sem valores financeiros, D0 sugerido).",
    inputSchema: {
      type: "object",
      properties: { client_id: { type: "string" } },
      required: ["client_id"],
    },
  },
  {
    name: "list_repository_links",
    access: "read",
    description:
      "Links de repositório Git do cliente (e herdados por operation_id/frente_id quando informados).",
    inputSchema: {
      type: "object",
      properties: {
        client_id: { type: "string" },
        operation_id: { type: "string" },
        frente_id: { type: "string" },
        limit: { type: "number" },
      },
      required: ["client_id"],
    },
  },
  {
    name: "create_repository_link",
    access: "write",
    idempotent: true,
    description:
      "Cria link de repositório (escopo client_id; operation_id/frente_id opcionais).",
    inputSchema: { type: "object", properties: { ...idem } },
  },
  {
    name: "update_repository_link",
    access: "write",
    idempotent: true,
    description: "Atualiza link de repositório.",
    inputSchema: {
      type: "object",
      properties: { link_id: { type: "string" }, ...idem },
      required: ["link_id"],
    },
  },
  {
    name: "delete_repository_link",
    access: "write",
    idempotent: true,
    description: "Remove link de repositório.",
    inputSchema: {
      type: "object",
      properties: { link_id: { type: "string" }, ...idem },
      required: ["link_id"],
    },
  },
  {
    name: "list_client_web_profiles",
    access: "read",
    description:
      "Site e perfis sociais do cliente (Instagram, TikTok, Google Meu Negócio).",
    inputSchema: {
      type: "object",
      properties: {
        client_id: { type: "string" },
        include_archived: { type: "boolean" },
        limit: { type: "number" },
      },
      required: ["client_id"],
    },
  },
  {
    name: "create_client_web_profile",
    access: "admin",
    idempotent: true,
    description: "Cria site ou perfil social do cliente (admin).",
    inputSchema: { type: "object", properties: { ...idem } },
  },
  {
    name: "update_client_web_profile",
    access: "admin",
    idempotent: true,
    description: "Atualiza site ou perfil social do cliente (admin).",
    inputSchema: {
      type: "object",
      properties: { profile_id: { type: "string" }, ...idem },
      required: ["profile_id"],
    },
  },
  {
    name: "archive_client_web_profile",
    access: "admin",
    idempotent: true,
    description: "Arquiva site ou perfil social do cliente (admin).",
    inputSchema: {
      type: "object",
      properties: { profile_id: { type: "string" }, ...idem },
      required: ["profile_id"],
    },
  },
  {
    name: "list_client_tech_items",
    access: "read",
    description: "Stack técnica do cliente.",
    inputSchema: {
      type: "object",
      properties: { client_id: { type: "string" } },
      required: ["client_id"],
    },
  },
  {
    name: "create_client_tech_item",
    access: "admin",
    idempotent: true,
    description: "Adiciona item à stack técnica (admin).",
    inputSchema: { type: "object", properties: { ...idem } },
  },
  {
    name: "update_client_tech_item",
    access: "admin",
    idempotent: true,
    description: "Atualiza item da stack técnica (admin; preserva id).",
    inputSchema: { type: "object", properties: { ...idem } },
  },
  {
    name: "delete_client_tech_item",
    access: "admin",
    idempotent: true,
    description: "Remove item da stack técnica (admin).",
    inputSchema: {
      type: "object",
      properties: { client_id: { type: "string" }, item_id: { type: "string" }, ...idem },
      required: ["client_id", "item_id"],
    },
  },
  {
    name: "list_client_software_items",
    access: "read",
    description: "Softwares que o cliente utiliza.",
    inputSchema: {
      type: "object",
      properties: { client_id: { type: "string" } },
      required: ["client_id"],
    },
  },
  {
    name: "create_client_software_item",
    access: "admin",
    idempotent: true,
    description:
      "Adiciona software do cliente (nome/finalidade/url workspace opcional; admin).",
    inputSchema: { type: "object", properties: { ...idem } },
  },
  {
    name: "update_client_software_item",
    access: "admin",
    idempotent: true,
    description: "Atualiza software do cliente (admin; preserva id).",
    inputSchema: { type: "object", properties: { ...idem } },
  },
  {
    name: "delete_client_software_item",
    access: "admin",
    idempotent: true,
    description: "Remove software do cliente (admin).",
    inputSchema: {
      type: "object",
      properties: { client_id: { type: "string" }, item_id: { type: "string" }, ...idem },
      required: ["client_id", "item_id"],
    },
  },
  {
    name: "list_client_contracts",
    access: "admin",
    description: "Contratos do cliente (admin).",
    inputSchema: {
      type: "object",
      properties: { client_id: { type: "string" } },
      required: ["client_id"],
    },
  },
  {
    name: "get_client_contract",
    access: "admin",
    description: "Detalhe contrato (admin).",
    inputSchema: {
      type: "object",
      properties: { contract_id: { type: "string" } },
      required: ["contract_id"],
    },
  },
  {
    name: "get_contract_signature_status",
    access: "admin",
    description:
      "Status de assinatura ZapSign do contrato e signatários (sem links). Admin only.",
    inputSchema: {
      type: "object",
      properties: { contract_id: { type: "string" } },
      required: ["contract_id"],
    },
  },
  {
    name: "update_client_contract",
    access: "admin",
    idempotent: true,
    description: "Atualiza metadados do contrato (sem trocar arquivo).",
    inputSchema: {
      type: "object",
      properties: { contract_id: { type: "string" }, ...idem },
      required: ["contract_id"],
    },
  },
  {
    name: "upload_client_contract",
    access: "admin",
    idempotent: true,
    description: "Cria contrato com arquivo base64 (≤5MB). Campos financeiros + implementation_fee opcional.",
    inputSchema: {
      type: "object",
      properties: {
        client_id: { type: "string" },
        filename: { type: "string" },
        mime_type: { type: "string" },
        content_base64: { type: "string" },
        ...idem,
      },
      required: ["client_id", "filename", "mime_type", "content_base64", "label", "status"],
    },
  },
  {
    name: "begin_client_contract_upload",
    access: "admin",
    description: "URL assinada de upload Storage (contratos >5MB).",
    inputSchema: {
      type: "object",
      properties: { client_id: { type: "string" }, filename: { type: "string" } },
      required: ["client_id", "filename"],
    },
  },
  {
    name: "finalize_client_contract_upload",
    access: "admin",
    idempotent: true,
    description: "Registra contrato após upload assinado.",
    inputSchema: {
      type: "object",
      properties: {
        client_id: { type: "string" },
        storage_path: { type: "string" },
        filename: { type: "string" },
        mime_type: { type: "string" },
        size_bytes: { type: "number" },
        ...idem,
      },
      required: ["client_id", "storage_path", "filename", "mime_type", "size_bytes", "label", "status"],
    },
  },
  {
    name: "get_client_contract_download_url",
    access: "admin",
    description: "URL assinada de download do contrato (1h).",
    inputSchema: {
      type: "object",
      properties: { contract_id: { type: "string" } },
      required: ["contract_id"],
    },
  },
  {
    name: "list_frentes",
    access: "read",
    description: "Frentes da operação.",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" }, include_archived: { type: "boolean" }, limit: { type: "number" } },
      required: ["operation_id"],
    },
  },
  {
    name: "get_frente",
    access: "read",
    description: "Detalhe frente (inclui produto vinculado).",
    inputSchema: {
      type: "object",
      properties: { frente_id: { type: "string" } },
      required: ["frente_id"],
    },
  },
  {
    name: "create_frente",
    access: "write",
    idempotent: true,
    description: "Cria frente (RLS).",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" }, ...idem },
      required: ["operation_id", "name", "cycle_type", "domain", "phase", "actionable_status"],
    },
  },
  {
    name: "update_frente",
    access: "write",
    idempotent: true,
    description: "Atualiza frente; preserva product_id se enviado.",
    inputSchema: {
      type: "object",
      properties: { frente_id: { type: "string" }, ...idem },
      required: ["frente_id", "name", "cycle_type", "domain", "phase", "actionable_status"],
    },
  },
  {
    name: "archive_frente",
    access: "write",
    idempotent: true,
    description: "Arquiva frente (cascata). confirm: true.",
    inputSchema: {
      type: "object",
      properties: { frente_id: { type: "string" }, confirm: { type: "boolean" }, ...idem },
      required: ["frente_id", "confirm"],
    },
  },
  {
    name: "list_task_statuses",
    access: "read",
    description:
      "Catálogo configurável de status de tarefa (chave, rótulo PT, cor, ordem, categoria semântica, flags sistema/ativo). Somente leitura.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "list_tasks",
    access: "read",
    description:
      "Lista tarefas (RLS). Filtros opcionais combináveis: client_id, operation_id, frente_id, status[], assignee_person_id, area_tasks_only.",
    inputSchema: {
      type: "object",
      properties: {
        client_id: { type: "string" },
        operation_id: { type: "string" },
        frente_id: { type: "string" },
        assignee_person_id: { type: "string" },
        area_tasks_only: { type: "boolean" },
        status: { type: "array", items: { type: "string" } },
        limit: { type: "number" },
        offset: { type: "number" },
      },
    },
  },
  {
    name: "list_activity_events",
    access: "read",
    description:
      "Histórico de atividade (RLS). Informe task_id ou operation_id. Filtros: category (all|created|updated|status|assignee|comments), date_preset (all|today|7d|30d).",
    inputSchema: {
      type: "object",
      properties: {
        task_id: { type: "string" },
        operation_id: { type: "string" },
        category: {
          type: "string",
          enum: ["all", "created", "updated", "status", "assignee", "comments"],
        },
        date_preset: { type: "string", enum: ["all", "today", "7d", "30d"] },
        limit: { type: "number" },
        offset: { type: "number" },
      },
    },
  },
  {
    name: "get_task",
    access: "read",
    description: "Detalhe tarefa.",
    inputSchema: {
      type: "object",
      properties: { task_id: { type: "string" } },
      required: ["task_id"],
    },
  },
  {
    name: "create_task",
    access: "write",
    idempotent: true,
    description: "Cria tarefa de entrega Geral/Design. task_kind general (padrão), geral (alias) ou design. Design exige design_briefing/copy/format/dimensions/quantity/reviewer_id; revisor é profiles.id interno com acesso existente, não persons.id.",
    inputSchema: {
      type: "object",
      properties: { frente_id: { type: "string" }, title: { type: "string" }, ...idem },
      required: ["frente_id", "title"],
    },
  },
  {
    name: "update_task",
    access: "write",
    idempotent: true,
    description:
      "Atualiza tarefa (campos parciais). Entrega: frente_id move na mesma operação. Campos desconhecidos são rejeitados.",
    inputSchema: {
      type: "object",
      properties: { task_id: { type: "string" }, ...idem },
      required: ["task_id"],
    },
  },
  {
    name: "delete_task",
    access: "admin",
    idempotent: true,
    description:
      "Exclui tarefa permanentemente (hard delete, como a UI). Subtarefas em cascata. Exige confirm: true e admin.",
    inputSchema: {
      type: "object",
      properties: {
        task_id: { type: "string" },
        confirm: { type: "boolean", const: true },
        ...idem,
      },
      required: ["task_id", "confirm"],
    },
  },
  {
    name: "register_design_delivery_version",
    access: "write",
    idempotent: true,
    description: "Registra nova versão Design por link http/https ou descrição (ou ambos), invalida aprovação anterior e envia a tarefa para Em revisão na mesma transação. Não aprova nem pede ajustes; decisão só na bancada por revisor/admin. Use idempotency_key em retries.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "change_task_status",
    access: "write",
    idempotent: true,
    description: "Muda status da tarefa.",
    inputSchema: {
      type: "object",
      properties: { task_id: { type: "string" }, status: { type: "string" }, ...idem },
      required: ["task_id", "status"],
    },
  },
  {
    name: "add_task_comment",
    access: "write",
    idempotent: true,
    description: "Comentário em tarefa.",
    inputSchema: {
      type: "object",
      properties: { task_id: { type: "string" }, body: { type: "string" }, ...idem },
      required: ["task_id", "body"],
    },
  },
  {
    name: "send_task_whatsapp_charge",
    access: "write",
    idempotent: true,
    description:
      "Dispara template Zernio deliveryos_cobranca_tarefa para responsáveis da tarefa (Utility pt_BR). Requer ZERNIO_API_KEY no servidor.",
    inputSchema: {
      type: "object",
      properties: {
        task_id: { type: "string" },
        assignee_person_id: { type: "string" },
        ...idem,
      },
      required: ["task_id"],
    },
  },
  {
    name: "send_person_overdue_whatsapp_charge",
    access: "write",
    idempotent: true,
    description:
      "Cobrança batch de tarefas atrasadas de uma pessoa: 1 atrasada → deliveryos_cobranca_tarefa; 2+ → deliveryos_resumo_tarefas_atrasadas (1 mensagem).",
    inputSchema: {
      type: "object",
      properties: { person_id: { type: "string" }, ...idem },
      required: ["person_id"],
    },
  },
  {
    name: "send_all_overdue_whatsapp_charges",
    access: "write",
    idempotent: true,
    description:
      "Roda cobrança batch de atrasadas para cada pessoa com tarefa vencida (consolidação 2+ por pessoa). Automação/cron.",
    inputSchema: {
      type: "object",
      properties: { ...idem },
    },
  },
  {
    name: "list_persons",
    access: "read",
    description: "Pessoas (internas/externas).",
    inputSchema: {
      type: "object",
      properties: { client_id: { type: "string" }, limit: { type: "number" } },
    },
  },
  {
    name: "create_person",
    access: "write",
    idempotent: true,
    description: "Cria pessoa (kind internal|external).",
    inputSchema: { type: "object", properties: { ...idem } },
  },
  {
    name: "list_meetings",
    access: "read",
    description: "Reuniões da operação.",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" }, limit: { type: "number" } },
      required: ["operation_id"],
    },
  },
  {
    name: "create_meeting",
    access: "write",
    idempotent: true,
    description: "Cria reunião.",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" }, ...idem },
      required: ["operation_id", "title", "scheduled_at", "visibility"],
    },
  },
  {
    name: "list_decisions",
    access: "read",
    description: "Decisões da operação.",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" }, limit: { type: "number" } },
      required: ["operation_id"],
    },
  },
  {
    name: "create_decision",
    access: "write",
    idempotent: true,
    description: "Registra decisão.",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" }, ...idem },
      required: ["operation_id", "title", "decision", "visibility", "decided_at"],
    },
  },
  {
    name: "get_operation_briefing",
    access: "read",
    description: "Briefing vivo da operação.",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" } },
      required: ["operation_id"],
    },
  },
  {
    name: "upsert_operation_briefing",
    access: "write",
    idempotent: true,
    description: "Cria/atualiza briefing.",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" }, ...idem },
      required: ["operation_id"],
    },
  },
  {
    name: "list_service_products",
    access: "read",
    description:
      "Catálogo de produtos (inclui description e content_ref; sem preços secretos).",
    inputSchema: {
      type: "object",
      properties: { include_archived: { type: "boolean" }, limit: { type: "number" } },
    },
  },
  {
    name: "list_villains",
    access: "read",
    description: "Vilões canônicos.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "list_quick_win_catalog",
    access: "read",
    description: "Catálogo admin de quick wins.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "list_attachments",
    access: "read",
    description: "Anexos da operação (metadados).",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" }, limit: { type: "number" } },
      required: ["operation_id"],
    },
  },
  {
    name: "upload_attachment",
    access: "write",
    idempotent: true,
    description: "Envia anexo base64 (≤5MB) com path operation_id/.",
    inputSchema: {
      type: "object",
      properties: {
        operation_id: { type: "string" },
        filename: { type: "string" },
        mime_type: { type: "string" },
        content_base64: { type: "string" },
        ...idem,
      },
      required: ["operation_id", "filename", "mime_type", "content_base64"],
    },
  },
  {
    name: "get_attachment_download_url",
    access: "read",
    description: "URL assinada de download de anexo.",
    inputSchema: {
      type: "object",
      properties: { attachment_id: { type: "string" } },
      required: ["attachment_id"],
    },
  },
  {
    name: "create_service_product",
    access: "admin",
    idempotent: true,
    description: "Catálogo admin: cria produto (service_products).",
    inputSchema: { type: "object", properties: { ...idem } },
  },
  {
    name: "update_service_product",
    access: "admin",
    idempotent: true,
    description: "Catálogo admin: atualiza produto.",
    inputSchema: {
      type: "object",
      properties: { product_id: { type: "string" }, ...idem },
      required: ["product_id"],
    },
  },
  {
    name: "archive_service_product",
    access: "admin",
    idempotent: true,
    description: "Catálogo admin: arquiva produto.",
    inputSchema: {
      type: "object",
      properties: { product_id: { type: "string" }, ...idem },
      required: ["product_id"],
    },
  },
  {
    name: "restore_service_product",
    access: "admin",
    idempotent: true,
    description: "Catálogo admin: restaura produto arquivado.",
    inputSchema: {
      type: "object",
      properties: { product_id: { type: "string" }, ...idem },
      required: ["product_id"],
    },
  },
  {
    name: "create_quick_win_catalog_item",
    access: "admin",
    idempotent: true,
    description: "Catálogo admin: tipo de quick win.",
    inputSchema: { type: "object", properties: { ...idem } },
  },
  {
    name: "list_task_templates",
    access: "read",
    description: "Biblioteca global de modelos de tarefa (fora de Operações).",
    inputSchema: {
      type: "object",
      properties: {
        include_archived: { type: "boolean" },
        limit: { type: "number" },
      },
    },
  },
  {
    name: "get_task_template",
    access: "read",
    description: "Modelo de tarefa com itens ordenados e subtarefas.",
    inputSchema: {
      type: "object",
      properties: { template_id: { type: "string" } },
      required: ["template_id"],
    },
  },
  {
    name: "create_task_template",
    access: "write",
    idempotent: true,
    description: "Cria modelo global (metadados). Itens via UI ou SQL.",
    inputSchema: { type: "object", properties: { ...idem } },
  },
  {
    name: "apply_task_template",
    access: "write",
    idempotent: true,
    description:
      "Aplica modelo em Operação+Frente; cria tarefas com hierarquia e prazos relativos.",
    inputSchema: { type: "object", properties: { ...idem } },
  },
  {
    name: "archive_quick_win_catalog_item",
    access: "admin",
    idempotent: true,
    description: "Catálogo admin: arquiva tipo QW.",
    inputSchema: {
      type: "object",
      properties: { catalog_item_id: { type: "string" }, ...idem },
      required: ["catalog_item_id"],
    },
  },
  {
    name: "list_allocations",
    access: "read",
    description: "Alocações da frente.",
    inputSchema: {
      type: "object",
      properties: { frente_id: { type: "string" } },
      required: ["frente_id"],
    },
  },
  {
    name: "create_allocation",
    access: "write",
    idempotent: true,
    description: "Cria alocação pessoa×frente.",
    inputSchema: {
      type: "object",
      properties: { frente_id: { type: "string" }, ...idem },
      required: ["frente_id", "person_id", "role", "start_date"],
    },
  },
  {
    name: "update_allocation",
    access: "write",
    idempotent: true,
    description: "Atualiza alocação.",
    inputSchema: {
      type: "object",
      properties: { allocation_id: { type: "string" }, ...idem },
      required: ["allocation_id", "person_id", "role", "start_date"],
    },
  },
  {
    name: "list_quick_wins",
    access: "read",
    description: "Quick wins da operação.",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" }, limit: { type: "number" } },
      required: ["operation_id"],
    },
  },
  {
    name: "create_quick_win",
    access: "write",
    idempotent: true,
    description: "Cria quick win + impactos (cap vilão).",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" }, ...idem },
      required: ["operation_id", "title", "happened_at"],
    },
  },
  {
    name: "list_sla_incidents",
    access: "read",
    description: "Incidentes SLA da operação.",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" }, limit: { type: "number" } },
      required: ["operation_id"],
    },
  },
  {
    name: "create_sla_incident",
    access: "write",
    idempotent: true,
    description: "Abre incidente SLA.",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" }, ...idem },
      required: ["operation_id", "title", "severity", "status", "opened_at"],
    },
  },
  {
    name: "update_sla_incident",
    access: "write",
    idempotent: true,
    description: "Atualiza incidente SLA.",
    inputSchema: {
      type: "object",
      properties: { incident_id: { type: "string" }, ...idem },
      required: ["incident_id", "title", "severity", "status", "opened_at"],
    },
  },
  {
    name: "list_operation_ntfy_topics",
    access: "read",
    description: "Lista tópicos ntfy mapeados na operação.",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" }, limit: { type: "number" } },
      required: ["operation_id"],
    },
  },
  {
    name: "create_operation_ntfy_topic",
    access: "write",
    idempotent: true,
    description: "Cadastra mapeamento tópico ntfy → operação.",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" }, topic: { type: "string" }, ...idem },
      required: ["operation_id", "topic", "default_problem_origin"],
    },
  },
  {
    name: "delete_operation_ntfy_topic",
    access: "write",
    idempotent: true,
    description: "Remove mapeamento de tópico ntfy.",
    inputSchema: {
      type: "object",
      properties: {
        operation_id: { type: "string" },
        topic_id: { type: "string" },
        ...idem,
      },
      required: ["operation_id", "topic_id"],
    },
  },
  {
    name: "list_ntfy_unmapped_alerts",
    access: "read",
    description: "Fila de triagem: alertas ntfy sem tópico mapeado (admin).",
    inputSchema: {
      type: "object",
      properties: { limit: { type: "number" } },
    },
  },
  {
    name: "list_task_webhook_destinations",
    access: "admin",
    description: "Lista destinos de webhook de tarefa (sem segredo).",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "create_task_webhook_destination",
    access: "admin",
    idempotent: true,
    description: "Cria destino de webhook de tarefa com segredo de assinatura.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        target_url: { type: "string" },
        signing_secret: { type: "string" },
        enabled: { type: "boolean" },
        event_task_created: { type: "boolean" },
        event_task_status_changed: { type: "boolean" },
        event_task_completed: { type: "boolean" },
        event_task_comment_added: { type: "boolean" },
        ...idem,
      },
      required: ["name", "target_url", "signing_secret"],
    },
  },
  {
    name: "update_task_webhook_destination",
    access: "admin",
    idempotent: true,
    description: "Atualiza destino de webhook de tarefa; segredo opcional.",
    inputSchema: {
      type: "object",
      properties: {
        destination_id: { type: "string" },
        name: { type: "string" },
        target_url: { type: "string" },
        signing_secret: { type: "string" },
        enabled: { type: "boolean" },
        event_task_created: { type: "boolean" },
        event_task_status_changed: { type: "boolean" },
        event_task_completed: { type: "boolean" },
        event_task_comment_added: { type: "boolean" },
        ...idem,
      },
      required: ["destination_id"],
    },
  },
  {
    name: "test_task_webhook_destination",
    access: "admin",
    idempotent: true,
    description: "Enfileira e tenta enviar evento task.webhook_test para o destino.",
    inputSchema: {
      type: "object",
      properties: { destination_id: { type: "string" }, ...idem },
      required: ["destination_id"],
    },
  },
  {
    name: "list_task_webhook_deliveries",
    access: "admin",
    description: "Últimas entregas da fila outbox de webhooks de tarefa.",
    inputSchema: {
      type: "object",
      properties: {
        destination_id: { type: "string" },
        limit: { type: "number" },
      },
    },
  },
  {
    name: "list_operation_costs",
    access: "read",
    description: "Lista custos ad-hoc da operação (operation_costs).",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" } },
      required: ["operation_id"],
    },
  },
  {
    name: "get_operation_monthly_costs",
    access: "read",
    description:
      "Breakdown mensal vigente, upcoming_costs (início futuro), projected_breakdown/projected_margin e margem sobre MRR.",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" } },
      required: ["operation_id"],
    },
  },
  {
    name: "create_operation_cost",
    access: "admin",
    idempotent: true,
    description:
      "Adiciona custo à operação (categoria, recorrência, datas).",
    inputSchema: {
      type: "object",
      properties: {
        operation_id: { type: "string" },
        category: {
          type: "string",
          enum: ["comissoes", "servicos_terceiros", "time", "infra"],
        },
        ...idem,
      },
      required: [
        "operation_id",
        "category",
        "label",
        "amount",
        "recurrence",
        "started_at",
      ],
    },
  },
  {
    name: "update_operation_cost",
    access: "admin",
    idempotent: true,
    description:
      "Atualiza custo parcialmente. notes e ended_at: null limpam (clearable).",
    inputSchema: {
      type: "object",
      properties: {
        cost_id: { type: "string" },
        category: {
          type: "string",
          enum: [
            "comissoes",
            "servicos_terceiros",
            "time",
            "infra",
            "a_classificar",
          ],
        },
        notes: { type: ["string", "null"] },
        ended_at: { type: ["string", "null"] },
        ...idem,
      },
      required: ["cost_id"],
    },
  },
  {
    name: "activate_partner_commission_rules_v2",
    access: "admin",
    idempotent: false,
    description:
      "Virada de comissão parceiro v2: converte custos percentuais elegíveis para fixo (pares cost_id + amount), backfill de repasses, religa vínculos e recalcula pendentes. Idempotente se já ativado.",
    inputSchema: {
      type: "object",
      properties: {
        conversions: {
          type: "array",
          items: {
            type: "object",
            properties: {
              cost_id: { type: "string" },
              amount: { type: "number" },
            },
            required: ["cost_id", "amount"],
          },
        },
      },
      required: ["conversions"],
    },
  },
  {
    name: "void_operation_cost",
    access: "admin",
    idempotent: true,
    description:
      "Anula um lançamento de custo (erro de cadastro). Exclui de listagens e cálculos; alternativa segura a end_operation_cost para custos com início no futuro.",
    inputSchema: {
      type: "object",
      properties: {
        cost_id: { type: "string" },
        void_reason: { type: "string", maxLength: 500 },
        ...idem,
      },
      required: ["cost_id"],
    },
  },
  {
    name: "delete_operation_cost",
    access: "admin",
    idempotent: true,
    description: "Remove um custo da operação.",
    inputSchema: {
      type: "object",
      properties: { cost_id: { type: "string" }, ...idem },
      required: ["cost_id"],
    },
  },
  {
    name: "list_meeting_agenda_items",
    access: "read",
    description: "Itens de pauta da reunião.",
    inputSchema: {
      type: "object",
      properties: { meeting_id: { type: "string" } },
      required: ["meeting_id"],
    },
  },
  {
    name: "add_meeting_agenda_item",
    access: "write",
    idempotent: true,
    description: "Adiciona item de pauta.",
    inputSchema: {
      type: "object",
      properties: { meeting_id: { type: "string" }, title: { type: "string" }, ...idem },
      required: ["meeting_id", "title"],
    },
  },
  {
    name: "update_meeting_agenda_item",
    access: "write",
    idempotent: true,
    description: "Atualiza item de pauta.",
    inputSchema: {
      type: "object",
      properties: { agenda_item_id: { type: "string" }, ...idem },
      required: ["agenda_item_id"],
    },
  },
  {
    name: "list_meeting_next_steps",
    access: "read",
    description: "Próximos passos da reunião.",
    inputSchema: {
      type: "object",
      properties: { meeting_id: { type: "string" } },
      required: ["meeting_id"],
    },
  },
  {
    name: "add_meeting_next_step",
    access: "write",
    idempotent: true,
    description: "Adiciona próximo passo.",
    inputSchema: {
      type: "object",
      properties: { meeting_id: { type: "string" }, description: { type: "string" }, ...idem },
      required: ["meeting_id", "description"],
    },
  },
  {
    name: "update_meeting_next_step",
    access: "write",
    idempotent: true,
    description: "Atualiza próximo passo.",
    inputSchema: {
      type: "object",
      properties: { next_step_id: { type: "string" }, ...idem },
      required: ["next_step_id"],
    },
  },
  {
    name: "promote_meeting_next_step_to_task",
    access: "write",
    idempotent: true,
    description: "Cria tarefa na Frente a partir do próximo passo, já vinculada.",
    inputSchema: {
      type: "object",
      properties: {
        next_step_id: { type: "string" },
        frente_id: { type: "string" },
        ...idem,
      },
      required: ["next_step_id", "frente_id"],
    },
  },
  {
    name: "list_operation_risk_blockers",
    access: "read",
    description:
      "Riscos e bloqueios da operação (fora do SLA Dryos).",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" }, limit: { type: "number" } },
      required: ["operation_id"],
    },
  },
  {
    name: "create_operation_risk_blocker",
    access: "write",
    idempotent: true,
    description: "Registra risco ou bloqueio na operação.",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" }, title: { type: "string" }, ...idem },
      required: ["operation_id", "title", "kind"],
    },
  },
  {
    name: "update_operation_risk_blocker",
    access: "write",
    idempotent: true,
    description: "Atualiza risco/bloqueio; null limpa vínculos opcionais.",
    inputSchema: {
      type: "object",
      properties: { risk_blocker_id: { type: "string" }, ...idem },
      required: ["risk_blocker_id"],
    },
  },
  {
    name: "list_operation_villains",
    access: "read",
    description: "Vilões vinculados à operação (progresso).",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" } },
      required: ["operation_id"],
    },
  },
  {
    name: "create_client_contract",
    access: "admin",
    idempotent: true,
    description:
      "Cria contrato só metadados (sem arquivo). Para PDF use upload_client_contract.",
    inputSchema: {
      type: "object",
      properties: { client_id: { type: "string" }, ...idem },
      required: ["client_id", "label"],
    },
  },
  {
    name: "list_client_charges",
    access: "admin",
    description: "Lista cobranças do cliente (previstas, pagas, atrasadas).",
    inputSchema: {
      type: "object",
      properties: {
        client_id: { type: "string" },
        contract_id: { type: "string" },
        limit: { type: "number" },
      },
      required: ["client_id"],
    },
  },
  {
    name: "generate_client_charges",
    access: "admin",
    idempotent: true,
    description:
      "Gera cobranças previstas a partir do contrato vigente (mensalidade + implantação).",
    inputSchema: {
      type: "object",
      properties: {
        contract_id: { type: "string" },
        months_ahead: { type: "number", description: "1–36, default 12" },
      },
      required: ["contract_id"],
    },
  },
  {
    name: "create_client_charge",
    access: "admin",
    description:
      "Lança cobrança avulsa/retroativa (mensalidade, implantação ou avulsa) com competência e vencimento.",
    inputSchema: {
      type: "object",
      properties: {
        client_id: { type: "string" },
        client_contract_id: { type: ["string", "null"] },
        operation_id: { type: ["string", "null"] },
        charge_type: {
          type: "string",
          enum: ["mensalidade", "implantacao", "avulsa"],
        },
        competence: { type: "string", description: "AAAA-MM-DD" },
        due_date: { type: "string" },
        amount: { type: "number" },
        notes: { type: ["string", "null"] },
        paid_at: { type: ["string", "null"] },
        paid_amount: { type: ["number", "null"] },
        payment_method: { type: ["string", "null"] },
        gateway_fee: { type: ["number", "null"] },
        settled_at: { type: ["string", "null"] },
        net_received: { type: ["number", "null"] },
      },
      required: [
        "client_id",
        "charge_type",
        "competence",
        "due_date",
        "amount",
      ],
    },
  },
  {
    name: "mark_client_charge_paid",
    access: "admin",
    idempotent: true,
    description:
      "Registra pagamento (valor e data); quitado se paid_amount >= net_due (líquido após desconto).",
    inputSchema: {
      type: "object",
      properties: {
        charge_id: { type: "string" },
        paid_at: { type: "string", description: "AAAA-MM-DD" },
        paid_amount: { type: "number" },
        payment_method: { type: "string" },
        gateway_fee: { type: ["number", "null"] },
        settled_at: { type: ["string", "null"], description: "Data em caixa" },
        net_received: { type: ["number", "null"] },
      },
      required: ["charge_id", "paid_at", "paid_amount"],
    },
  },
  {
    name: "get_financial_settings",
    access: "admin",
    description: "Lê caixa base (saldo inicial e data de referência).",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "update_financial_settings",
    access: "admin",
    idempotent: true,
    description: "Atualiza caixa base global.",
    inputSchema: {
      type: "object",
      properties: {
        initial_cash_balance: { type: ["number", "null"] },
        initial_cash_date: { type: ["string", "null"] },
        monthly_profit_goal: { type: "number" },
        notes: { type: ["string", "null"] },
      },
    },
  },
  {
    name: "get_real_cash_flow_summary",
    access: "admin",
    description:
      "Fluxo de caixa real consolidado com projeção dos próximos 30 dias e próximos eventos.",
    inputSchema: {
      type: "object",
      properties: {
        as_of: { type: "string", description: "AAAA-MM-DD" },
      },
    },
  },
  {
    name: "list_financial_liabilities",
    access: "admin",
    description: "Lista passivos/dívidas Dryos (financial_liabilities).",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "create_financial_liability",
    access: "admin",
    idempotent: true,
    description: "Cria passivo/dívida Dryos.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        creditor: { type: "string" },
        kind: { type: "string" },
        original_amount: { type: "number" },
        remaining_balance: { type: "number" },
        installment_amount: { type: "number" },
        due_day: { type: "number" },
      },
      required: ["name", "creditor", "kind", "original_amount", "remaining_balance"],
    },
  },
  {
    name: "update_financial_liability",
    access: "admin",
    idempotent: true,
    description: "Atualiza passivo financeiro.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
    },
  },
  {
    name: "generate_liability_payables",
    access: "admin",
    idempotent: true,
    description:
      "Gera parcela do passivo em accounts_payable para a competência (idempotente).",
    inputSchema: {
      type: "object",
      properties: {
        liability_id: { type: "string" },
        competence_month: { type: "string" },
      },
      required: ["liability_id", "competence_month"],
    },
  },
  {
    name: "list_contract_price_steps",
    access: "admin",
    description: "Lista degraus de preço de um contrato.",
    inputSchema: {
      type: "object",
      properties: { contract_id: { type: "string" } },
      required: ["contract_id"],
    },
  },
  {
    name: "upsert_contract_price_step",
    access: "admin",
    idempotent: true,
    description: "Cria ou atualiza degrau de mensalidade (effective_from = 1º dia do mês).",
    inputSchema: {
      type: "object",
      properties: {
        contract_id: { type: "string" },
        effective_from: { type: "string" },
        monthly_amount: { type: "number" },
        notes: { type: "string" },
      },
      required: ["contract_id", "effective_from", "monthly_amount"],
    },
  },
  {
    name: "delete_contract_price_step",
    access: "admin",
    description: "Remove degrau de preço por id.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
    },
  },
  {
    name: "list_receivables",
    access: "admin",
    description:
      "Lista global de cobranças (contas a receber) com totais do mês e atraso.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "list_payables",
    access: "admin",
    description:
      "Leitura historica agregada (disbursements + company_payables legado). Fonte operacional do Caixa Real e da DRE: list_accounts_payable.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "create_company_payable",
    access: "admin",
    idempotent: true,
    description:
      "LEGADO BLOQUEADO: company_payables nao aceita novos lancamentos. Use create_account_payable.",
    inputSchema: {
      type: "object",
      properties: {
        description: { type: "string" },
        category: {
          type: "string",
          description: "ferramentas|servicos|time|impostos|outros",
        },
        amount: { type: "number" },
        due_date: { type: "string" },
        notes: { type: "string" },
        client_id: { type: "string" },
        operation_id: { type: "string" },
        recurrence_monthly: { type: "boolean" },
      },
      required: ["description", "category", "amount", "due_date"],
    },
  },
  {
    name: "mark_company_payable_paid",
    access: "admin",
    idempotent: true,
    description:
      "LEGADO BLOQUEADO: company_payables nao aceita baixa. Use mark_account_payable_paid na copia em accounts_payable.",
    inputSchema: {
      type: "object",
      properties: {
        payable_id: { type: "string" },
        paid_at: { type: "string" },
        paid_amount: { type: "number" },
        payment_method: { type: "string" },
      },
      required: ["payable_id", "paid_at", "paid_amount"],
    },
  },
  {
    name: "update_company_payable",
    access: "admin",
    idempotent: true,
    description:
      "LEGADO BLOQUEADO: company_payables nao aceita edicao. Use list_accounts_payable + update_account_payable.",
    inputSchema: {
      type: "object",
      properties: {
        payable_id: { type: "string" },
        description: { type: "string" },
        category: {
          type: "string",
          description: "ferramentas|servicos|time|impostos|outros",
        },
        amount: { type: "number" },
        due_date: { type: "string" },
        notes: { type: ["string", "null"] },
        client_id: { type: ["string", "null"] },
        operation_id: { type: ["string", "null"] },
        recurrence_monthly: { type: "boolean" },
      },
      required: ["payable_id"],
    },
  },
  {
    name: "delete_company_payable",
    access: "admin",
    idempotent: true,
    description:
      "LEGADO BLOQUEADO: company_payables nao aceita exclusao. Use delete_account_payable na copia em accounts_payable.",
    inputSchema: {
      type: "object",
      properties: {
        payable_id: { type: "string" },
        confirm: { type: "boolean", const: true },
        ...idem,
      },
      required: ["payable_id", "confirm"],
    },
  },
  {
    name: "list_accounts_payable",
    access: "admin",
    description:
      "Lista contas a pagar reais (accounts_payable) com filtros opcionais de competência, status e categoria.",
    inputSchema: {
      type: "object",
      properties: {
        competence_month: { type: "string" },
        status: { type: "string" },
        category: { type: "string" },
      },
    },
  },
  {
    name: "generate_monthly_payables",
    access: "admin",
    idempotent: true,
    description:
      "Gera lançamentos do mês a partir de operation_costs recorrentes e, opcionalmente, guia DAS (competência anterior, vencimento dia 20).",
    inputSchema: {
      type: "object",
      properties: {
        competence_month: { type: "string" },
        include_das: { type: "boolean" },
      },
      required: ["competence_month"],
    },
  },
  {
    name: "create_account_payable",
    access: "admin",
    idempotent: true,
    description: "Cria lançamento avulso em accounts_payable.",
    inputSchema: {
      type: "object",
      properties: {
        description: { type: "string" },
        category: { type: "string" },
        kind: { type: "string" },
        competence_month: { type: "string" },
        due_date: { type: "string" },
        amount: { type: "number" },
        operation_id: { type: "string" },
        operation_cost_id: { type: "string" },
        notes: { type: "string" },
      },
      required: [
        "description",
        "category",
        "kind",
        "competence_month",
        "due_date",
        "amount",
      ],
    },
  },
  {
    name: "update_account_payable",
    access: "admin",
    idempotent: true,
    description: "Atualiza accounts_payable não paga ou cancela.",
    inputSchema: {
      type: "object",
      properties: {
        payable_id: { type: "string" },
        description: { type: "string" },
        category: { type: "string" },
        kind: { type: "string" },
        competence_month: { type: "string" },
        due_date: { type: "string" },
        amount: { type: "number" },
        operation_id: { type: ["string", "null"] },
        notes: { type: ["string", "null"] },
        status: { type: "string" },
      },
      required: ["payable_id"],
    },
  },
  {
    name: "mark_account_payable_paid",
    access: "admin",
    idempotent: true,
    description: "Baixa accounts_payable (paid_at, paid_amount).",
    inputSchema: {
      type: "object",
      properties: {
        payable_id: { type: "string" },
        paid_at: { type: "string" },
        paid_amount: { type: "number" },
      },
      required: ["payable_id", "paid_at", "paid_amount"],
    },
  },
  {
    name: "undo_account_payable_payment",
    access: "admin",
    idempotent: true,
    description: "Desfaz baixa de accounts_payable paga.",
    inputSchema: {
      type: "object",
      properties: { payable_id: { type: "string" } },
      required: ["payable_id"],
    },
  },
  {
    name: "delete_account_payable",
    access: "admin",
    idempotent: true,
    description:
      "Exclui accounts_payable não paga. Exige confirm: true.",
    inputSchema: {
      type: "object",
      properties: {
        payable_id: { type: "string" },
        confirm: { type: "boolean", const: true },
        ...idem,
      },
      required: ["payable_id", "confirm"],
    },
  },
  {
    name: "list_referral_partners",
    access: "admin",
    description:
      "Lista parceiros indicadores (nome, e-mail, commission_payment_day 1–30).",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "get_referral_partner",
    access: "admin",
    description: "Detalhe de parceiro por partner_id.",
    inputSchema: {
      type: "object",
      properties: { partner_id: { type: "string" } },
      required: ["partner_id"],
    },
  },
  {
    name: "create_referral_partner",
    access: "admin",
    idempotent: true,
    description:
      "Cadastra parceiro indicador. commission_payment_day opcional (1–30).",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        email: { type: "string" },
        notes: { type: "string" },
        commission_payment_day: { type: "number", minimum: 1, maximum: 30 },
      },
      required: ["name"],
    },
  },
  {
    name: "update_referral_partner",
    access: "admin",
    idempotent: true,
    description: "Atualiza parceiro (parcial). commission_payment_day 1–30 ou null.",
    inputSchema: {
      type: "object",
      properties: {
        partner_id: { type: "string" },
        name: { type: "string" },
        email: { type: "string" },
        notes: { type: "string" },
        commission_payment_day: { type: ["number", "null"], minimum: 1, maximum: 30 },
      },
      required: ["partner_id"],
    },
  },
  {
    name: "list_client_charge_disbursements",
    access: "admin",
    description:
      "Despesas do recebimento (comissão/outros). Filtro client_id ou client_charge_id.",
    inputSchema: {
      type: "object",
      properties: {
        client_id: { type: "string" },
        client_charge_id: { type: "string" },
      },
    },
  },
  {
    name: "create_client_charge_disbursement",
    access: "admin",
    idempotent: true,
    description:
      "Lança despesa após cobrança paga. comissao exige referral_partner_id.",
    inputSchema: {
      type: "object",
      properties: {
        client_charge_id: { type: "string" },
        client_id: { type: "string" },
        category: { type: "string", enum: ["comissao", "outros"] },
        amount: { type: "number" },
        description: { type: "string" },
        referral_partner_id: { type: "string" },
      },
      required: ["client_charge_id", "client_id", "category", "amount"],
    },
  },
  {
    name: "mark_client_charge_disbursement_paid",
    access: "admin",
    idempotent: true,
    description: "Marca pagamento ao parceiro (paid_at na despesa).",
    inputSchema: {
      type: "object",
      properties: {
        disbursement_id: { type: "string" },
        paid_at: { type: "string" },
      },
      required: ["disbursement_id", "paid_at"],
    },
  },
  {
    name: "update_client_charge_disbursement",
    access: "admin",
    idempotent: true,
    description:
      "Ajusta despesa de recebimento (operation_cost_id, due_date, amount). Só despesa não paga; custo na mesma operação da cobrança e mesmo parceiro.",
    inputSchema: {
      type: "object",
      properties: {
        disbursement_id: { type: "string" },
        operation_cost_id: { type: ["string", "null"] },
        due_date: { type: "string" },
        amount: { type: "number" },
      },
      required: ["disbursement_id"],
    },
  },
  {
    name: "update_client_charge",
    access: "admin",
    description:
      "Atualiza cobrança (patch parcial): valor, competência, vencimento, liquidação, desconto, operation_id. Status prevista/emitida só sem pagamento.",
    inputSchema: {
      type: "object",
      properties: {
        charge_id: { type: "string" },
        amount: { type: "number" },
        competence: { type: "string" },
        due_date: { type: "string" },
        notes: { type: ["string", "null"] },
        discount_kind: { type: "string", enum: ["none", "fixed", "percent"] },
        discount_input: { type: ["number", "null"] },
        status: { type: "string", enum: ["prevista", "emitida"] },
        operation_id: { type: ["string", "null"] },
        gateway_fee: { type: ["number", "null"] },
        settled_at: { type: ["string", "null"] },
        net_received: { type: ["number", "null"] },
      },
      required: ["charge_id"],
    },
  },
  {
    name: "delete_client_charge",
    access: "admin",
    description:
      "Remove cobrança sem pagamento registrado. Falha se já houver recebimento.",
    inputSchema: {
      type: "object",
      properties: { charge_id: { type: "string" } },
      required: ["charge_id"],
    },
  },
  {
    name: "cancel_client_charge",
    access: "admin",
    description:
      "Cancela cobrança com pagamento (status cancelada); não remove do histórico.",
    inputSchema: {
      type: "object",
      properties: { charge_id: { type: "string" } },
      required: ["charge_id"],
    },
  },
  {
    name: "undo_client_charge_payment",
    access: "admin",
    description:
      "Desfaz recebimento manual (sem gateway). Opcional new_paid_amount para ajuste parcial.",
    inputSchema: {
      type: "object",
      properties: {
        charge_id: { type: "string" },
        new_paid_amount: { type: "number" },
      },
      required: ["charge_id"],
    },
  },
  {
    name: "list_client_credentials",
    access: "read",
    description:
      "Lista credenciais do cofre (metadados apenas — sem senha).",
    inputSchema: {
      type: "object",
      properties: {
        client_id: { type: "string" },
        include_archived: { type: "boolean" },
      },
      required: ["client_id"],
    },
  },
  {
    name: "create_client_credential",
    access: "write",
    description:
      "Cria credencial no cofre (senha cifrada no servidor). Requer VAULT_ENCRYPTION_KEY.",
    inputSchema: {
      type: "object",
      properties: {
        client_id: { type: "string" },
        operation_id: { type: ["string", "null"] },
        service_name: { type: "string" },
        url: { type: ["string", "null"] },
        login_username: { type: ["string", "null"] },
        password: { type: "string" },
        notes: { type: ["string", "null"] },
        two_factor_notes: { type: ["string", "null"] },
      },
      required: ["client_id", "service_name", "password"],
    },
  },
  {
    name: "update_client_credential",
    access: "write",
    description: "Atualiza metadados ou senha de uma credencial.",
    inputSchema: {
      type: "object",
      properties: {
        client_id: { type: "string" },
        credential_id: { type: "string" },
        operation_id: { type: ["string", "null"] },
        service_name: { type: "string" },
        url: { type: ["string", "null"] },
        login_username: { type: ["string", "null"] },
        password: { type: "string" },
        notes: { type: ["string", "null"] },
        two_factor_notes: { type: ["string", "null"] },
      },
      required: ["client_id", "credential_id"],
    },
  },
  {
    name: "archive_client_credential",
    access: "write",
    description: "Arquiva credencial (soft delete).",
    inputSchema: {
      type: "object",
      properties: {
        client_id: { type: "string" },
        credential_id: { type: "string" },
      },
      required: ["client_id", "credential_id"],
    },
  },
  {
    name: "reveal_client_credential",
    access: "write",
    description:
      "Revela a senha de UMA credencial e registra auditoria com motivo.",
    inputSchema: {
      type: "object",
      properties: {
        credential_id: { type: "string" },
        reason: { type: "string" },
      },
      required: ["credential_id", "reason"],
    },
  },
  {
    name: "list_client_credential_audit_logs",
    access: "read",
    description: "Lista eventos de auditoria do cofre do cliente.",
    inputSchema: {
      type: "object",
      properties: {
        client_id: { type: "string" },
        limit: { type: "number" },
      },
      required: ["client_id"],
    },
  },
  {
    name: "list_client_acquisition_costs",
    access: "admin",
    description:
      "Lista custos de aquisição (CAC) do cliente e total.",
    inputSchema: {
      type: "object",
      properties: { client_id: { type: "string" } },
      required: ["client_id"],
    },
  },
  {
    name: "create_client_acquisition_cost",
    access: "admin",
    description: "Registra custo pontual de aquisição do cliente (CAC).",
    inputSchema: {
      type: "object",
      properties: {
        client_id: { type: "string" },
        spent_on: { type: "string" },
        description: { type: "string" },
        category: { type: "string" },
        amount: { type: "number" },
      },
      required: ["client_id", "spent_on", "description", "category", "amount"],
    },
  },
  {
    name: "update_client_acquisition_cost",
    access: "admin",
    description: "Atualiza item de CAC.",
    inputSchema: {
      type: "object",
      properties: {
        acquisition_cost_id: { type: "string" },
        spent_on: { type: "string" },
        description: { type: "string" },
        category: { type: "string" },
        amount: { type: "number" },
      },
      required: ["acquisition_cost_id"],
    },
  },
  {
    name: "delete_client_acquisition_cost",
    access: "admin",
    description: "Remove item de CAC.",
    inputSchema: {
      type: "object",
      properties: { acquisition_cost_id: { type: "string" } },
      required: ["acquisition_cost_id"],
    },
  },
  {
    name: "get_person",
    access: "read",
    description: "Detalhe de pessoa.",
    inputSchema: {
      type: "object",
      properties: { person_id: { type: "string" } },
      required: ["person_id"],
    },
  },
  {
    name: "update_person",
    access: "write",
    idempotent: true,
    description: "Atualiza pessoa (= updatePersonAction).",
    inputSchema: {
      type: "object",
      properties: { person_id: { type: "string" }, ...idem },
      required: ["person_id"],
    },
  },
  {
    name: "archive_person",
    access: "admin",
    idempotent: true,
    description: "Arquiva pessoa (= archivePersonAction).",
    inputSchema: {
      type: "object",
      properties: { person_id: { type: "string" }, ...idem },
      required: ["person_id"],
    },
  },
  {
    name: "get_meeting",
    access: "read",
    description: "Reunião + participantes.",
    inputSchema: {
      type: "object",
      properties: { meeting_id: { type: "string" } },
      required: ["meeting_id"],
    },
  },
  {
    name: "update_meeting",
    access: "write",
    idempotent: true,
    description:
      "Atualiza reunião, campos Granola (texto/ref), participantes. Sem sync externo.",
    inputSchema: {
      type: "object",
      properties: { meeting_id: { type: "string" }, ...idem },
      required: ["meeting_id"],
    },
  },
  {
    name: "get_decision",
    access: "read",
    description: "Detalhe de decisão.",
    inputSchema: {
      type: "object",
      properties: { decision_id: { type: "string" } },
      required: ["decision_id"],
    },
  },
  {
    name: "update_decision",
    access: "write",
    idempotent: true,
    description: "Atualiza decisão (= updateDecisionAction).",
    inputSchema: {
      type: "object",
      properties: { decision_id: { type: "string" }, ...idem },
      required: ["decision_id"],
    },
  },
  {
    name: "get_allocation",
    access: "read",
    description: "Detalhe de alocação.",
    inputSchema: {
      type: "object",
      properties: { allocation_id: { type: "string" } },
      required: ["allocation_id"],
    },
  },
  {
    name: "end_allocation",
    access: "write",
    idempotent: true,
    description: "Encerra alocação (end_date). Substitui deleteAllocationAction no MCP.",
    inputSchema: {
      type: "object",
      properties: { allocation_id: { type: "string" }, end_date: { type: "string" }, ...idem },
      required: ["allocation_id", "end_date"],
    },
  },
  {
    name: "get_quick_win",
    access: "read",
    description: "Quick win + impactos.",
    inputSchema: {
      type: "object",
      properties: { quick_win_id: { type: "string" } },
      required: ["quick_win_id"],
    },
  },
  {
    name: "update_quick_win",
    access: "write",
    idempotent: true,
    description: "Atualiza quick win (= updateQuickWinAction).",
    inputSchema: {
      type: "object",
      properties: { quick_win_id: { type: "string" }, ...idem },
      required: ["quick_win_id"],
    },
  },
  {
    name: "end_operation_cost",
    access: "admin",
    idempotent: true,
    description: "Encerra custo (ended_at). Substitui delete no MCP.",
    inputSchema: {
      type: "object",
      properties: { cost_id: { type: "string" }, ended_at: { type: "string" }, ...idem },
      required: ["cost_id", "ended_at"],
    },
  },
  {
    name: "create_area_task",
    access: "write",
    idempotent: true,
    description: "Tarefa de área XOR frente (= createAreaTaskAction).",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" }, area_id: { type: "string" }, ...idem },
      required: ["operation_id", "area_id", "title", "status"],
    },
  },
  {
    name: "list_operation_comments",
    access: "read",
    description: "Thread de comentários da operação.",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" } },
      required: ["operation_id"],
    },
  },
  {
    name: "add_operation_comment",
    access: "write",
    idempotent: true,
    description: "Comentário na operação (= createOperationCommentAction).",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" }, body: { type: "string" }, ...idem },
      required: ["operation_id", "body"],
    },
  },
  {
    name: "update_operation_comment",
    access: "write",
    idempotent: true,
    description: "Edita comentário (= updateOperationCommentAction, RLS autor).",
    inputSchema: {
      type: "object",
      properties: { comment_id: { type: "string" }, body: { type: "string" }, ...idem },
      required: ["comment_id", "body"],
    },
  },
  {
    name: "assign_operation_villain",
    access: "write",
    idempotent: true,
    description: "Atribui vilão (= assignVillainAction).",
    inputSchema: {
      type: "object",
      properties: { operation_id: { type: "string" }, ...idem },
      required: ["operation_id", "villain_id", "initial_severity", "progress_pct"],
    },
  },
  {
    name: "update_operation_villain",
    access: "write",
    idempotent: true,
    description: "Atualiza evidência (= updateOperationVillainAction).",
    inputSchema: {
      type: "object",
      properties: { operation_villain_id: { type: "string" }, ...idem },
      required: ["operation_villain_id"],
    },
  },
  {
    name: "restore_quick_win_catalog_item",
    access: "admin",
    idempotent: true,
    description: "Restaura item QW catálogo (= restoreQuickWinCatalogAction).",
    inputSchema: {
      type: "object",
      properties: { catalog_item_id: { type: "string" }, ...idem },
      required: ["catalog_item_id"],
    },
  },
  {
    name: "get_client_diagnostic",
    access: "read",
    description: "Diagnóstico do cliente (simples ou gestão, último registro).",
    inputSchema: {
      type: "object",
      properties: { client_id: { type: "string" } },
      required: ["client_id"],
    },
  },
  {
    name: "upsert_client_diagnostic",
    access: "write",
    idempotent: true,
    description: "Notas diagnóstico simples (= upsertDiagnosticAction).",
    inputSchema: {
      type: "object",
      properties: { client_id: { type: "string" }, ...idem },
      required: ["client_id", "notes"],
    },
  },
  {
    name: "save_management_diagnostic",
    access: "write",
    idempotent: true,
    description:
      "Diagnóstico gestão: persiste respostas e recomputa scores localmente (sem API externa).",
    inputSchema: {
      type: "object",
      properties: { client_id: { type: "string" }, diagnostic_id: { type: "string" }, ...idem },
      required: ["client_id"],
    },
  },
];

export const MCP_TOOL_DEFINITIONS: McpToolDefinition[] = applyZodInputSchemas(
  BASE_MCP_TOOL_DEFINITIONS,
);

export function mcpToolAccess(name: string): McpAccess | null {
  return MCP_TOOL_DEFINITIONS.find((t) => t.name === name)?.access ?? null;
}

export function mcpToolIsIdempotent(name: string): boolean {
  return MCP_TOOL_DEFINITIONS.find((t) => t.name === name)?.idempotent === true;
}
