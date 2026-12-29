import { clientSchema, clientUpdateMcpSchema } from "@/lib/validators/client";
import { decisionSchema } from "@/lib/validators/decision";
import { allocationSchema } from "@/lib/validators/allocation";
import {
  mcpUpdateOperationCostSchema,
  operationCostCreateSchema,
} from "@/lib/validators/operationCost";
import { quickWinSchema } from "@/lib/validators/quick-win";
import { personSchema } from "@/lib/validators/person";
import { meetingSchema } from "@/lib/validators/meeting";
import { incidentSchema } from "@/lib/validators/incident";
import { frenteSchema } from "@/lib/validators/frente";
import { briefingSchema } from "@/lib/validators/briefing";
import { diagnosticSchema } from "@/lib/validators/diagnostic";
import { managementDiagnosticSaveSchema } from "@/lib/validators/management-diagnostic";
import { serviceProductSchema } from "@/lib/validators/service-product";
import { quickWinCatalogSchema } from "@/lib/validators/quick-win-catalog";
import {
  applyTaskTemplateSchema,
  taskTemplateSchema,
} from "@/lib/validators/task-template";
import {
  assignVillainSchema,
  editOperationVillainSchema,
} from "@/lib/validators/operation-villain";
import { mcpDeleteTaskSchema, mcpUpdateTaskSchema } from "@/lib/mcp/tool-args/task-update";
import { mcpDecisionUpdateSchema } from "@/lib/mcp/tool-args/decision-update";
import {
  mcpCreateOperationRiskBlockerSchema,
  mcpPromoteMeetingNextStepSchema,
  mcpUpdateOperationRiskBlockerSchema,
} from "@/lib/mcp/tool-args/operation-risk-blocker-update";
import {
  mcpAddMeetingNextStepSchema,
  mcpMeetingCreateExtrasSchema,
  mcpMeetingUpdateBodySchema,
  mcpUpdateMeetingNextStepSchema,
} from "@/lib/mcp/tool-args/meeting-update";
import { mcpTaskStatusKeySchema } from "@/lib/validators/task";
import { mcpTaskCreateFields, mcpRegisterDesignDeliverySchema } from "@/lib/mcp/tool-args/task-design";
import { CATALOG_OFFER_GROUPS } from "@/lib/catalog/catalog-offer";
import { WRITABLE_STATUSES } from "@/lib/utils/operation-status";
import type { McpToolDefinition } from "@/lib/mcp/tools/registry-types";
import { z } from "zod";
import {
  clientContractMcpBodySchema,
  createClientContractMcpSchema,
  updateClientContractMcpSchema,
} from "@/lib/mcp/tool-args/contracts";
import { mcpInputSchemaFromZod } from "@/lib/mcp/tool-args/mcp-json-schema";
import {
  repositoryLinkCreateSchema,
  repositoryLinkUpdateSchema,
} from "@/lib/validators/repository-link";
import {
  clientWebProfileCreateSchema,
  clientWebProfileUpdateSchema,
} from "@/lib/validators/client-web-profile";
import { operationNtfyTopicSchema } from "@/lib/validators/operation-ntfy-topic";
import {
  clientTechItemSchema,
  clientTechItemUpdateSchema,
} from "@/lib/validators/client-tech-item";
import {
  clientSoftwareItemSchema,
  clientSoftwareItemUpdateSchema,
} from "@/lib/validators/client-software-item";
import { createInvitationSchema } from "@/lib/validators/client-registration";
import {
  clientCustomFieldDefinitionCreateSchema,
  clientCustomFieldDefinitionUpdateSchema,
} from "@/lib/validators/client-custom-field";
import { clientAcquisitionCostMcpSchema } from "@/lib/validators/client-acquisition-cost";
import { operationTaxRateSchema } from "@/lib/validators/operation-tax-rate";
import { mcpDeleteCompanyPayableSchema } from "@/lib/validators/company-payable";
import {
  createAccountPayableSchema,
  generateMonthlyPayablesSchema,
  listAccountsPayableFiltersSchema,
  markAccountPayablePaidSchema,
  mcpDeleteAccountPayableSchema,
  mcpUpdateAccountPayableSchema,
} from "@/lib/validators/account-payable";

const uuid = z.string().uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const operationMcpBody = z
  .object({
    client_id: uuid.optional(),
    catalog_group: z.enum(CATALOG_OFFER_GROUPS),
    name: z.string().trim().min(1).max(160),
    status: z.enum(WRITABLE_STATUSES as [string, ...string[]]),
    recurrence: z.enum(["mensal", "trimestral", "anual", "unica"]).optional(),
    monthly_recurring_revenue: z.number().nonnegative().nullable().optional(),
    start_date: isoDate.optional(),
    end_date: isoDate.optional(),
    response_hours: z.number().int().min(0).max(720).optional(),
    resolution_hours: z.number().int().min(0).max(720).optional(),
    diagnostic_id: uuid.optional(),
    notification_webhook_url: z.string().max(500).optional(),
    is_delivery: z.boolean().optional(),
  })
  .superRefine((d, ctx) => {
    if (d.start_date && d.end_date && d.end_date < d.start_date) {
      ctx.addIssue({ code: "custom", message: "end_date ≥ start_date", path: ["end_date"] });
    }
  });

export const MCP_TOOL_ZOD_ARGS: Record<string, z.ZodType> = {
  create_client: clientSchema,
  update_client: clientUpdateMcpSchema.extend({ client_id: uuid }),
  update_client_journey_status: z.object({
    client_id: uuid,
    journey_status: z.enum([
      "em_cadastro",
      "onboarding_pendente",
      "onboarding_agendado",
      "em_implantacao",
      "ativo",
      "pausado",
      "encerrado",
    ]),
    idempotency_key: z.string().min(8).max(200).optional(),
  }),
  archive_client: z.object({ client_id: uuid, confirm: z.literal(true) }),
  restore_client: z.object({ client_id: uuid }),
  create_client_contract: createClientContractMcpSchema,
  update_client_contract: updateClientContractMcpSchema,
  upload_client_contract: createClientContractMcpSchema.extend({
    filename: z.string().min(1).max(255),
    mime_type: z.string().min(1).max(120),
    content_base64: z.string().min(1),
  }),
  finalize_client_contract_upload: createClientContractMcpSchema.extend({
    storage_path: z.string().min(3),
    filename: z.string().min(1),
    mime_type: z.string().min(1),
    size_bytes: z.number().int().positive().max(52_428_800),
  }),
  create_operation: operationMcpBody,
  update_operation: operationMcpBody.extend({ operation_id: uuid }),
  archive_operation: z.object({ operation_id: uuid, confirm: z.literal(true) }),
  add_operation_member: z.object({ operation_id: uuid, profile_id: uuid }),
  remove_operation_member: z.object({ operation_id: uuid, profile_id: uuid }),
  create_frente: frenteSchema.and(z.object({ operation_id: uuid })),
  update_frente: frenteSchema.and(z.object({ frente_id: uuid })),
  archive_frente: z.object({ frente_id: uuid, confirm: z.literal(true) }),
  create_task: mcpTaskCreateFields.safeExtend({ frente_id: uuid }),
  update_task: mcpUpdateTaskSchema,
  register_design_delivery_version: mcpRegisterDesignDeliverySchema,
  delete_task: mcpDeleteTaskSchema,
  change_task_status: z.object({ task_id: uuid, status: mcpTaskStatusKeySchema }),
  add_task_comment: z.object({ task_id: uuid, body: z.string().min(1).max(8000) }),
  create_area_task: mcpTaskCreateFields
    .safeExtend({ operation_id: uuid })
    .refine(
      (d: z.infer<typeof mcpTaskCreateFields> & { operation_id: string }) =>
        Boolean(d.area_id),
      { message: "area_id obrigatório" },
    ),
  create_person: personSchema,
  update_person: z.intersection(personSchema, z.object({ person_id: uuid })),
  archive_person: z.object({ person_id: uuid }),
  create_meeting: meetingSchema
    .and(z.object({ operation_id: uuid }))
    .and(mcpMeetingCreateExtrasSchema),
  update_meeting: mcpMeetingUpdateBodySchema,
  add_meeting_next_step: mcpAddMeetingNextStepSchema,
  update_meeting_next_step: mcpUpdateMeetingNextStepSchema,
  promote_meeting_next_step_to_task: mcpPromoteMeetingNextStepSchema,
  list_operation_risk_blockers: z.object({
    operation_id: uuid,
    limit: z.number().int().positive().max(100).optional(),
  }),
  create_operation_risk_blocker: mcpCreateOperationRiskBlockerSchema,
  update_operation_risk_blocker: mcpUpdateOperationRiskBlockerSchema,
  create_decision: decisionSchema.and(z.object({ operation_id: uuid })),
  update_decision: mcpDecisionUpdateSchema,
  upsert_operation_briefing: briefingSchema.and(z.object({ operation_id: uuid })),
  create_allocation: allocationSchema.and(z.object({ frente_id: uuid })),
  update_allocation: allocationSchema.and(z.object({ allocation_id: uuid })),
  end_allocation: z.object({ allocation_id: uuid, end_date: isoDate }),
  create_quick_win: quickWinSchema.and(z.object({ operation_id: uuid })),
  update_quick_win: quickWinSchema.and(z.object({ quick_win_id: uuid })),
  create_sla_incident: incidentSchema.and(z.object({ operation_id: uuid })),
  update_sla_incident: incidentSchema.and(z.object({ incident_id: uuid })),
  create_operation_cost: z.intersection(
    operationCostCreateSchema,
    z.object({ operation_id: uuid }),
  ),
  update_operation_cost: mcpUpdateOperationCostSchema,
  end_operation_cost: z.object({ cost_id: uuid, ended_at: isoDate }),
  void_operation_cost: z.object({
    cost_id: uuid,
    void_reason: z.string().max(500).optional(),
  }),
  delete_operation_cost: z.object({ cost_id: uuid }),
  get_operation_monthly_costs: z.object({ operation_id: uuid }),
  get_client_financial_summary: z.object({ client_id: uuid }),
  create_service_product: serviceProductSchema,
  update_service_product: serviceProductSchema.extend({ product_id: uuid }),
  archive_service_product: z.object({ product_id: uuid }),
  restore_service_product: z.object({ product_id: uuid }),
  create_quick_win_catalog_item: quickWinCatalogSchema,
  archive_quick_win_catalog_item: z.object({ catalog_item_id: uuid }),
  restore_quick_win_catalog_item: z.object({ catalog_item_id: uuid }),
  create_task_template: taskTemplateSchema,
  apply_task_template: applyTaskTemplateSchema,
  assign_operation_villain: assignVillainSchema.and(z.object({ operation_id: uuid })),
  update_operation_villain: editOperationVillainSchema.and(z.object({ operation_villain_id: uuid })),
  add_operation_comment: z.object({ operation_id: uuid, body: z.string().min(1).max(8000) }),
  update_operation_comment: z.object({ comment_id: uuid, body: z.string().min(1).max(8000) }),
  upsert_client_diagnostic: diagnosticSchema.and(z.object({ client_id: uuid })),
  save_management_diagnostic: managementDiagnosticSaveSchema.and(
    z.object({
      client_id: uuid,
      diagnostic_id: uuid.optional(),
    }),
  ),
  list_repository_links: z.object({
    client_id: uuid,
    operation_id: uuid.optional(),
    frente_id: uuid.optional(),
    limit: z.number().int().positive().max(100).optional(),
  }),
  create_repository_link: repositoryLinkCreateSchema,
  update_repository_link: repositoryLinkUpdateSchema,
  delete_repository_link: z.object({ link_id: uuid }),
  list_client_web_profiles: z.object({
    client_id: uuid,
    include_archived: z.boolean().optional(),
    limit: z.number().int().positive().max(100).optional(),
  }),
  create_client_web_profile: clientWebProfileCreateSchema,
  update_client_web_profile: clientWebProfileUpdateSchema,
  archive_client_web_profile: z.object({ profile_id: uuid }),
  list_client_custom_field_definitions: z.object({
    include_archived: z.boolean().optional(),
  }),
  create_client_custom_field_definition: clientCustomFieldDefinitionCreateSchema,
  update_client_custom_field_definition: clientCustomFieldDefinitionUpdateSchema.and(
    z.object({ field_definition_id: uuid }),
  ),
  archive_client_custom_field_definition: z.object({
    field_definition_id: uuid,
    archived: z.boolean().optional(),
  }),
  set_client_custom_field_values: z.object({
    client_id: uuid,
    custom_fields: z.record(z.string(), z.unknown()),
  }),
  list_operation_ntfy_topics: z.object({
    operation_id: uuid,
    limit: z.number().int().positive().max(100).optional(),
  }),
  create_operation_ntfy_topic: operationNtfyTopicSchema.and(
    z.object({ operation_id: uuid }),
  ),
  delete_operation_ntfy_topic: z.object({
    operation_id: uuid,
    topic_id: uuid,
  }),
  list_ntfy_unmapped_alerts: z.object({
    limit: z.number().int().positive().max(100).optional(),
  }),
  list_client_tech_items: z.object({ client_id: uuid }),
  create_client_tech_item: clientTechItemSchema.and(z.object({ client_id: uuid })),
  update_client_tech_item: clientTechItemUpdateSchema,
  delete_client_tech_item: z.object({ client_id: uuid, item_id: uuid }),
  list_client_software_items: z.object({ client_id: uuid }),
  create_client_software_item: clientSoftwareItemSchema.and(
    z.object({ client_id: uuid }),
  ),
  update_client_software_item: clientSoftwareItemUpdateSchema,
  delete_client_software_item: z.object({ client_id: uuid, item_id: uuid }),
  create_client_registration_invitation: createInvitationSchema,
  list_client_registration_invitations: z.object({
    status: z
      .enum(["enviado", "preenchido", "aprovado", "expirado", "cancelado"])
      .optional(),
    limit: z.number().int().positive().max(100).optional(),
    offset: z.number().int().nonnegative().optional(),
  }),
  get_client_registration_submission: z.object({ invitation_id: uuid }),
  approve_client_registration_invitation: z.object({ invitation_id: uuid }),
  get_client_intake_status: z.object({ client_id: uuid }),
  update_operation_tax_rate: operationTaxRateSchema.extend({
    operation_id: uuid,
  }),
  list_client_acquisition_costs: z.object({ client_id: uuid }),
  create_client_acquisition_cost: clientAcquisitionCostMcpSchema.extend({
    client_id: uuid,
  }),
  update_client_acquisition_cost: clientAcquisitionCostMcpSchema.extend({
    acquisition_cost_id: uuid,
  }),
  delete_client_acquisition_cost: z.object({
    acquisition_cost_id: uuid,
  }),
  delete_company_payable: mcpDeleteCompanyPayableSchema,
  list_accounts_payable: listAccountsPayableFiltersSchema,
  generate_monthly_payables: generateMonthlyPayablesSchema,
  create_account_payable: createAccountPayableSchema,
  update_account_payable: mcpUpdateAccountPayableSchema,
  mark_account_payable_paid: markAccountPayablePaidSchema.extend({
    payable_id: z.string().uuid(),
  }),
  undo_account_payable_payment: z.object({ payable_id: z.string().uuid() }),
  delete_account_payable: mcpDeleteAccountPayableSchema,
};

/** Ferramentas com schema Zod `.strict()` — catálogo publica additionalProperties: false. */
const MCP_STRICT_INPUT_TOOLS = new Set([
  "register_design_delivery_version",
  "update_task",
  "delete_task",
  "delete_company_payable",
]);

export function applyZodInputSchemas(definitions: McpToolDefinition[]): McpToolDefinition[] {
  return definitions.map((d) => {
    const zod = MCP_TOOL_ZOD_ARGS[d.name];
    if (!zod) return d;
    const strict = MCP_STRICT_INPUT_TOOLS.has(d.name);
    return {
      ...d,
      inputSchema: mcpInputSchemaFromZod(
        zod,
        strict ? { additionalProperties: false } : {},
      ),
    };
  });
}
