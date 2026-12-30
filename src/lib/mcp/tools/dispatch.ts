import type { McpAuthContext } from "@/lib/mcp/resolve-caller-jwt";
import { mcpHasWriteScope } from "@/lib/mcp/scope";
import {
  mcpGetAttachmentDownloadUrl,
  mcpListAttachments,
  mcpListQuickWinCatalog,
  mcpListServiceProducts,
  mcpListCatalogVillains,
  mcpUploadAttachment,
} from "@/lib/mcp/tools/catalog-attachment-tools";
import {
  mcpCreateClient,
  mcpGetClient,
  mcpGetClientFinancialSummary,
  mcpListClients,
  mcpRestoreClient,
  mcpUpdateClient,
  mcpUpdateClientJourneyStatus,
  mcpArchiveClient,
} from "@/lib/mcp/tools/clients-tools";
import {
  mcpArchiveClientCustomFieldDefinition,
  mcpCreateClientCustomFieldDefinition,
  mcpListClientCustomFieldDefinitions,
  mcpSetClientCustomFieldValues,
  mcpUpdateClientCustomFieldDefinition,
} from "@/lib/mcp/tools/client-custom-fields-tools";
import {
  mcpApproveClientRegistrationInvitation,
  mcpCreateClientRegistrationInvitation,
  mcpGetClientRegistrationSubmission,
  mcpListClientRegistrationInvitations,
} from "@/lib/mcp/tools/client-registration-tools";
import {
  mcpCreateClientSoftwareItem,
  mcpCreateClientTechItem,
  mcpDeleteClientSoftwareItem,
  mcpDeleteClientTechItem,
  mcpListClientSoftwareItems,
  mcpListClientTechItems,
  mcpUpdateClientSoftwareItem,
  mcpUpdateClientTechItem,
} from "@/lib/mcp/tools/client-tooling-tools";
import {
  mcpArchiveClientWebProfile,
  mcpCreateClientWebProfile,
  mcpListClientWebProfiles,
  mcpUpdateClientWebProfile,
} from "@/lib/mcp/tools/client-web-profiles-tools";
import {
  mcpCreateRepositoryLink,
  mcpDeleteRepositoryLink,
  mcpListRepositoryLinks,
  mcpUpdateRepositoryLink,
} from "@/lib/mcp/tools/repository-links-tools";
import {
  mcpCreateOperationNtfyTopic,
  mcpDeleteOperationNtfyTopic,
  mcpListNtfyUnmappedAlerts,
  mcpListOperationNtfyTopics,
} from "@/lib/mcp/tools/operation-ntfy-topics-tools";
import {
  mcpCreateTaskWebhookDestination,
  mcpListTaskWebhookDeliveries,
  mcpListTaskWebhookDestinations,
  mcpTestTaskWebhookDestination,
  mcpUpdateTaskWebhookDestination,
} from "@/lib/mcp/tools/task-webhook-tools";
import {
  mcpBeginClientContractUpload,
  mcpCreateClientContract,
  mcpFinalizeClientContractUpload,
  mcpGetClientContract,
  mcpGetClientContractDownloadUrl,
  mcpGetContractSignatureStatus,
  mcpListClientContracts,
  mcpUpdateClientContract,
  mcpUploadClientContract,
} from "@/lib/mcp/tools/contracts-tools";
import { mcpGetClientIntakeStatus } from "@/lib/mcp/tools/intake-tools";
import {
  mcpCancelClientCharge,
  mcpCreateClientCharge,
  mcpDeleteClientCharge,
  mcpGenerateClientCharges,
  mcpListClientCharges,
  mcpMarkClientChargePaid,
  mcpUndoClientChargePayment,
  mcpUpdateClientCharge,
} from "@/lib/mcp/tools/client-charges-tools";
import {
  mcpCreateCompanyPayable,
  mcpGetFinancialSettings,
  mcpListPayables,
  mcpListReceivables,
  mcpDeleteCompanyPayable,
  mcpMarkCompanyPayablePaid,
  mcpUpdateCompanyPayable,
  mcpUpdateFinancialSettings,
} from "@/lib/mcp/tools/finance-tools";
import {
  mcpCreateAccountPayable,
  mcpDeleteAccountPayable,
  mcpGenerateMonthlyPayables,
  mcpListAccountsPayable,
  mcpMarkAccountPayablePaid,
  mcpUndoAccountPayablePayment,
  mcpUpdateAccountPayable,
} from "@/lib/mcp/tools/accounts-payable-tools";
import {
  mcpCreateFinancialLiability,
  mcpDeleteContractPriceStep,
  mcpGenerateLiabilityPayables,
  mcpGetRealCashFlowSummary,
  mcpListContractPriceSteps,
  mcpListFinancialLiabilities,
  mcpUpdateFinancialLiability,
  mcpUpsertContractPriceStep,
} from "@/lib/mcp/tools/financial-clarity-pr3-tools";
import {
  mcpCreateClientChargeDisbursement,
  mcpListClientChargeDisbursements,
  mcpMarkClientChargeDisbursementPaid,
  mcpUpdateClientChargeDisbursement,
} from "@/lib/mcp/tools/charge-disbursement-tools";
import {
  mcpCreateReferralPartner,
  mcpGetReferralPartner,
  mcpListReferralPartners,
  mcpUpdateReferralPartner,
} from "@/lib/mcp/tools/referral-partner-tools";
import {
  mcpCreateDecision,
  mcpCreateMeeting,
  mcpCreatePerson,
  mcpGetOperationBriefing,
  mcpListDecisions,
  mcpListMeetings,
  mcpListPersons,
  mcpUpsertOperationBriefing,
} from "@/lib/mcp/tools/collaboration-tools";
import {
  mcpArchiveQuickWinCatalogItem,
  mcpArchiveServiceProduct,
  mcpCreateQuickWinCatalogItem,
  mcpCreateServiceProduct,
  mcpRestoreQuickWinCatalogItem,
  mcpRestoreServiceProduct,
  mcpUpdateServiceProduct,
} from "@/lib/mcp/tools/catalog-admin-tools";
import {
  mcpApplyTaskTemplate,
  mcpCreateTaskTemplate,
  mcpGetTaskTemplate,
  mcpListTaskTemplates,
} from "@/lib/mcp/tools/task-template-tools";
import {
  mcpAddMeetingAgendaItem,
  mcpAddMeetingNextStep,
  mcpCreateAllocation,
  mcpActivatePartnerCommissionRulesV2,
  mcpCreateOperationCost,
  mcpDeleteOperationCost,
  mcpCreateQuickWin,
  mcpCreateSlaIncident,
  mcpEndAllocation,
  mcpEndOperationCost,
  mcpVoidOperationCost,
  mcpGetAllocation,
  mcpGetQuickWin,
  mcpListAllocations,
  mcpListMeetingAgendaItems,
  mcpListMeetingNextSteps,
  mcpGetOperationMonthlyCosts,
  mcpListOperationCosts,
  mcpCreateOperationRiskBlocker,
  mcpListOperationRiskBlockers,
  mcpListOperationVillains,
  mcpListQuickWins,
  mcpPromoteMeetingNextStepToTask,
  mcpUpdateOperationRiskBlocker,
  mcpListSlaIncidents,
  mcpUpdateAllocation,
  mcpUpdateMeetingAgendaItem,
  mcpUpdateMeetingNextStep,
  mcpUpdateOperationCost,
  mcpUpdateQuickWin,
  mcpUpdateSlaIncident,
} from "@/lib/mcp/tools/delivery-ops-tools";
import {
  mcpArchiveFrente,
  mcpCreateFrente,
  mcpGetFrente,
  mcpListFrentes,
  mcpUpdateFrente,
} from "@/lib/mcp/tools/frentes-tools";
import {
  mcpAddOperationMember,
  mcpArchiveOperation,
  mcpCreateOperation,
  mcpGetOperation,
  mcpListOperationMembers,
  mcpListOperations,
  mcpRemoveOperationMember,
  mcpUpdateOperation,
} from "@/lib/mcp/tools/operations-tools";
import { mcpUpdateOperationTaxRate } from "@/lib/mcp/tools/operation-tax-rate-tools";
import {
  mcpCreateClientAcquisitionCost,
  mcpDeleteClientAcquisitionCost,
  mcpListClientAcquisitionCosts,
  mcpUpdateClientAcquisitionCost,
} from "@/lib/mcp/tools/client-acquisition-costs-tools";
import {
  mcpArchiveClientCredential,
  mcpCreateClientCredential,
  mcpListClientCredentialAuditLogs,
  mcpListClientCredentials,
  mcpRevealClientCredential,
  mcpUpdateClientCredential,
} from "@/lib/mcp/tools/client-credentials-tools";
import {
  mcpAddOperationComment,
  mcpArchivePerson,
  mcpAssignOperationVillain,
  mcpGetClientDiagnostic,
  mcpGetDecision,
  mcpGetMeeting,
  mcpGetPerson,
  mcpListOperationComments,
  mcpSaveManagementDiagnostic,
  mcpUpdateDecision,
  mcpUpdateMeeting,
  mcpUpdateOperationComment,
  mcpUpdateOperationVillain,
  mcpUpdatePerson,
  mcpUpsertClientDiagnostic,
} from "@/lib/mcp/tools/parity-tools";
import { mcpToolAccess } from "@/lib/mcp/tools/registry";
import { idempotencyKeyFromArgs, type McpHandlerContext } from "@/lib/mcp/tools/shared";
import {
  mcpAddTaskComment,
  mcpDeleteTask,
  mcpChangeTaskStatus,
  mcpCreateAreaTask,
  mcpCreateDeliveryTask,
  mcpGetTask,
  mcpListTasks,
  mcpListTaskStatuses,
  mcpUpdateTask,
  mcpRegisterDesignDeliveryVersion,
  mcpSendAllOverdueWhatsAppCharges,
  mcpSendPersonOverdueWhatsAppCharge,
  mcpSendTaskWhatsAppCharge,
} from "@/lib/mcp/tools/task-tools";
import { mcpListActivityEvents } from "@/lib/mcp/tools/activity-tools";

export type DispatchInput = {
  toolName: string;
  args: Record<string, unknown>;
  ctx: McpHandlerContext;
  mcpCtx?: McpAuthContext | undefined;
};

function flattenResult<T extends Record<string, unknown>>(r: {
  ok: boolean;
  message?: string;
  notFound?: boolean;
  forbidden?: boolean;
  data?: T;
}) {
  if (!r.ok) {
    return {
      ok: false as const,
      error: r.message ?? "Erro.",
      code: r.forbidden ? "forbidden" : r.notFound ? "not_found" : undefined,
    };
  }
  return { ok: true as const, ...(r.data ?? {}) };
}

export function mcpAccessDenied(
  toolName: string,
  mcpCtx?: McpAuthContext,
): { ok: false; error: string } | null {
  const access = mcpToolAccess(toolName);
  if (!access) return { ok: false, error: `Ferramenta desconhecida: ${toolName}` };
  if ((access === "write" || access === "admin") && mcpCtx && !mcpHasWriteScope(mcpCtx)) {
    return { ok: false, error: "Token somente leitura (read)." };
  }
  return null;
}

export async function dispatchMcpTool(input: DispatchInput): Promise<unknown> {
  const { toolName, args, ctx, mcpCtx } = input;
  const denied = mcpAccessDenied(toolName, mcpCtx);
  if (denied) return denied;

  switch (toolName) {
    case "list_operations": {
      const r = await mcpListOperations(ctx, args);
      return flattenResult(r);
    }
    case "get_operation": {
      const r = await mcpGetOperation(ctx, args);
      return flattenResult(r);
    }
    case "create_operation": {
      const r = await mcpCreateOperation(ctx, args);
      return flattenResult(r);
    }
    case "update_operation": {
      const r = await mcpUpdateOperation(ctx, args);
      return flattenResult(r);
    }
    case "update_operation_tax_rate": {
      const r = await mcpUpdateOperationTaxRate(ctx, args);
      return flattenResult(r);
    }
    case "list_client_acquisition_costs": {
      const r = await mcpListClientAcquisitionCosts(ctx, args);
      return flattenResult(r);
    }
    case "create_client_acquisition_cost": {
      const r = await mcpCreateClientAcquisitionCost(ctx, args);
      return flattenResult(r);
    }
    case "update_client_acquisition_cost": {
      const r = await mcpUpdateClientAcquisitionCost(ctx, args);
      return flattenResult(r);
    }
    case "delete_client_acquisition_cost": {
      const r = await mcpDeleteClientAcquisitionCost(ctx, args);
      return flattenResult(r);
    }
    case "archive_operation": {
      const r = await mcpArchiveOperation(ctx, args);
      return flattenResult(r);
    }
    case "list_operation_members": {
      const r = await mcpListOperationMembers(ctx, args);
      return flattenResult(r);
    }
    case "add_operation_member": {
      const r = await mcpAddOperationMember(ctx, args);
      return flattenResult(r);
    }
    case "remove_operation_member": {
      const r = await mcpRemoveOperationMember(ctx, args);
      return flattenResult(r);
    }
    case "list_clients": {
      const r = await mcpListClients(ctx, args);
      return flattenResult(r);
    }
    case "get_client": {
      const r = await mcpGetClient(ctx, args);
      return flattenResult(r);
    }
    case "get_client_financial_summary": {
      const r = await mcpGetClientFinancialSummary(ctx, args);
      return flattenResult(r);
    }
    case "create_client": {
      const r = await mcpCreateClient(ctx, args);
      return flattenResult(r);
    }
    case "update_client": {
      const r = await mcpUpdateClient(ctx, args);
      return flattenResult(r);
    }
    case "list_client_custom_field_definitions": {
      const r = await mcpListClientCustomFieldDefinitions(ctx, args);
      return flattenResult(r);
    }
    case "create_client_custom_field_definition": {
      const r = await mcpCreateClientCustomFieldDefinition(ctx, args);
      return flattenResult(r);
    }
    case "update_client_custom_field_definition": {
      const r = await mcpUpdateClientCustomFieldDefinition(ctx, args);
      return flattenResult(r);
    }
    case "archive_client_custom_field_definition": {
      const r = await mcpArchiveClientCustomFieldDefinition(ctx, args);
      return flattenResult(r);
    }
    case "set_client_custom_field_values": {
      const r = await mcpSetClientCustomFieldValues(ctx, args);
      return flattenResult(r);
    }
    case "update_client_journey_status": {
      const r = await mcpUpdateClientJourneyStatus(ctx, args);
      return flattenResult(r);
    }
    case "archive_client": {
      const r = await mcpArchiveClient(ctx, args);
      return flattenResult(r);
    }
    case "restore_client": {
      const r = await mcpRestoreClient(ctx, args);
      return flattenResult(r);
    }
    case "create_client_registration_invitation": {
      const r = await mcpCreateClientRegistrationInvitation(ctx, args);
      return flattenResult(r);
    }
    case "list_client_registration_invitations": {
      const r = await mcpListClientRegistrationInvitations(ctx, args);
      return flattenResult(r);
    }
    case "get_client_registration_submission": {
      const r = await mcpGetClientRegistrationSubmission(ctx, args);
      return flattenResult(r);
    }
    case "approve_client_registration_invitation": {
      const r = await mcpApproveClientRegistrationInvitation(ctx, args);
      return flattenResult(r);
    }
    case "get_client_intake_status": {
      const r = await mcpGetClientIntakeStatus(ctx, args);
      return flattenResult(r);
    }
    case "list_repository_links": {
      const r = await mcpListRepositoryLinks(ctx, args);
      return flattenResult(r);
    }
    case "create_repository_link": {
      const r = await mcpCreateRepositoryLink(ctx, args);
      return flattenResult(r);
    }
    case "update_repository_link": {
      const r = await mcpUpdateRepositoryLink(ctx, args);
      return flattenResult(r);
    }
    case "delete_repository_link": {
      const r = await mcpDeleteRepositoryLink(ctx, args);
      return flattenResult(r);
    }
    case "list_client_web_profiles": {
      const r = await mcpListClientWebProfiles(ctx, args);
      return flattenResult(r);
    }
    case "create_client_web_profile": {
      const r = await mcpCreateClientWebProfile(ctx, args);
      return flattenResult(r);
    }
    case "update_client_web_profile": {
      const r = await mcpUpdateClientWebProfile(ctx, args);
      return flattenResult(r);
    }
    case "archive_client_web_profile": {
      const r = await mcpArchiveClientWebProfile(ctx, args);
      return flattenResult(r);
    }
    case "list_client_tech_items": {
      const r = await mcpListClientTechItems(ctx, args);
      return flattenResult(r);
    }
    case "create_client_tech_item": {
      const r = await mcpCreateClientTechItem(ctx, args);
      return flattenResult(r);
    }
    case "update_client_tech_item": {
      const r = await mcpUpdateClientTechItem(ctx, args);
      return flattenResult(r);
    }
    case "delete_client_tech_item": {
      const r = await mcpDeleteClientTechItem(ctx, args);
      return flattenResult(r);
    }
    case "list_client_software_items": {
      const r = await mcpListClientSoftwareItems(ctx, args);
      return flattenResult(r);
    }
    case "create_client_software_item": {
      const r = await mcpCreateClientSoftwareItem(ctx, args);
      return flattenResult(r);
    }
    case "update_client_software_item": {
      const r = await mcpUpdateClientSoftwareItem(ctx, args);
      return flattenResult(r);
    }
    case "delete_client_software_item": {
      const r = await mcpDeleteClientSoftwareItem(ctx, args);
      return flattenResult(r);
    }
    case "list_client_contracts": {
      const r = await mcpListClientContracts(ctx, args);
      return flattenResult(r);
    }
    case "get_client_contract": {
      const r = await mcpGetClientContract(ctx, args);
      return flattenResult(r);
    }
    case "create_client_contract": {
      const r = await mcpCreateClientContract(ctx, args);
      return flattenResult(r);
    }
    case "update_client_contract": {
      const r = await mcpUpdateClientContract(ctx, args);
      return flattenResult(r);
    }
    case "upload_client_contract": {
      const r = await mcpUploadClientContract(ctx, args);
      return flattenResult(r);
    }
    case "begin_client_contract_upload": {
      const r = await mcpBeginClientContractUpload(ctx, args);
      return flattenResult(r);
    }
    case "finalize_client_contract_upload": {
      const r = await mcpFinalizeClientContractUpload(ctx, args);
      return flattenResult(r);
    }
    case "get_client_contract_download_url": {
      const r = await mcpGetClientContractDownloadUrl(ctx, args);
      return flattenResult(r);
    }
    case "get_contract_signature_status": {
      const r = await mcpGetContractSignatureStatus(ctx, args);
      return flattenResult(r);
    }
    case "list_client_charges": {
      const r = await mcpListClientCharges(ctx, args);
      return flattenResult(r);
    }
    case "generate_client_charges": {
      const r = await mcpGenerateClientCharges(ctx, args);
      return flattenResult(r);
    }
    case "create_client_charge": {
      const r = await mcpCreateClientCharge(ctx, args);
      return flattenResult(r);
    }
    case "mark_client_charge_paid": {
      const r = await mcpMarkClientChargePaid(ctx, args);
      return flattenResult(r);
    }
    case "list_receivables": {
      const r = await mcpListReceivables(ctx, args);
      return flattenResult(r);
    }
    case "get_financial_settings": {
      const r = await mcpGetFinancialSettings(ctx, args);
      return flattenResult(r);
    }
    case "update_financial_settings": {
      const r = await mcpUpdateFinancialSettings(ctx, args);
      return flattenResult(r);
    }
    case "list_payables": {
      const r = await mcpListPayables(ctx, args);
      return flattenResult(r);
    }
    case "create_company_payable": {
      const r = await mcpCreateCompanyPayable(ctx, args);
      return flattenResult(r);
    }
    case "mark_company_payable_paid": {
      const r = await mcpMarkCompanyPayablePaid(ctx, args);
      return flattenResult(r);
    }
    case "update_company_payable": {
      const r = await mcpUpdateCompanyPayable(ctx, args);
      return flattenResult(r);
    }
    case "delete_company_payable": {
      const r = await mcpDeleteCompanyPayable(ctx, args);
      return flattenResult(r);
    }
    case "list_accounts_payable": {
      const r = await mcpListAccountsPayable(ctx, args);
      return flattenResult(r);
    }
    case "generate_monthly_payables": {
      const r = await mcpGenerateMonthlyPayables(ctx, args);
      return flattenResult(r);
    }
    case "create_account_payable": {
      const r = await mcpCreateAccountPayable(ctx, args);
      return flattenResult(r);
    }
    case "update_account_payable": {
      const r = await mcpUpdateAccountPayable(ctx, args);
      return flattenResult(r);
    }
    case "mark_account_payable_paid": {
      const r = await mcpMarkAccountPayablePaid(ctx, args);
      return flattenResult(r);
    }
    case "undo_account_payable_payment": {
      const r = await mcpUndoAccountPayablePayment(ctx, args);
      return flattenResult(r);
    }
    case "delete_account_payable": {
      const r = await mcpDeleteAccountPayable(ctx, args);
      return flattenResult(r);
    }
    case "get_real_cash_flow_summary": {
      const r = await mcpGetRealCashFlowSummary(ctx, args);
      return flattenResult(r);
    }
    case "list_financial_liabilities": {
      const r = await mcpListFinancialLiabilities(ctx, args);
      return flattenResult(r);
    }
    case "create_financial_liability": {
      const r = await mcpCreateFinancialLiability(ctx, args);
      return flattenResult(r);
    }
    case "update_financial_liability": {
      const r = await mcpUpdateFinancialLiability(ctx, args);
      return flattenResult(r);
    }
    case "generate_liability_payables": {
      const r = await mcpGenerateLiabilityPayables(ctx, args);
      return flattenResult(r);
    }
    case "list_contract_price_steps": {
      const r = await mcpListContractPriceSteps(ctx, args);
      return flattenResult(r);
    }
    case "upsert_contract_price_step": {
      const r = await mcpUpsertContractPriceStep(ctx, args);
      return flattenResult(r);
    }
    case "delete_contract_price_step": {
      const r = await mcpDeleteContractPriceStep(ctx, args);
      return flattenResult(r);
    }
    case "list_referral_partners": {
      const r = await mcpListReferralPartners(ctx, args);
      return flattenResult(r);
    }
    case "get_referral_partner": {
      const r = await mcpGetReferralPartner(ctx, args);
      return flattenResult(r);
    }
    case "create_referral_partner": {
      const r = await mcpCreateReferralPartner(ctx, args);
      return flattenResult(r);
    }
    case "update_referral_partner": {
      const r = await mcpUpdateReferralPartner(ctx, args);
      return flattenResult(r);
    }
    case "list_client_charge_disbursements": {
      const r = await mcpListClientChargeDisbursements(ctx, args);
      return flattenResult(r);
    }
    case "create_client_charge_disbursement": {
      const r = await mcpCreateClientChargeDisbursement(ctx, args);
      return flattenResult(r);
    }
    case "mark_client_charge_disbursement_paid": {
      const r = await mcpMarkClientChargeDisbursementPaid(ctx, args);
      return flattenResult(r);
    }
    case "update_client_charge_disbursement": {
      const r = await mcpUpdateClientChargeDisbursement(ctx, args);
      return flattenResult(r);
    }
    case "update_client_charge": {
      const r = await mcpUpdateClientCharge(ctx, args);
      return flattenResult(r);
    }
    case "delete_client_charge": {
      const r = await mcpDeleteClientCharge(ctx, args);
      return flattenResult(r);
    }
    case "cancel_client_charge": {
      const r = await mcpCancelClientCharge(ctx, args);
      return flattenResult(r);
    }
    case "undo_client_charge_payment": {
      const r = await mcpUndoClientChargePayment(ctx, args);
      return flattenResult(r);
    }
    case "list_client_credentials": {
      const r = await mcpListClientCredentials(ctx, args);
      return flattenResult(r);
    }
    case "create_client_credential": {
      const r = await mcpCreateClientCredential(ctx, args);
      return flattenResult(r);
    }
    case "update_client_credential": {
      const r = await mcpUpdateClientCredential(ctx, args);
      return flattenResult(r);
    }
    case "archive_client_credential": {
      const r = await mcpArchiveClientCredential(ctx, args);
      return flattenResult(r);
    }
    case "reveal_client_credential": {
      const r = await mcpRevealClientCredential(ctx, args, mcpCtx);
      return flattenResult(r);
    }
    case "list_client_credential_audit_logs": {
      const r = await mcpListClientCredentialAuditLogs(ctx, args);
      return flattenResult(r);
    }
    case "list_frentes": {
      const r = await mcpListFrentes(ctx, args);
      return flattenResult(r);
    }
    case "get_frente": {
      const r = await mcpGetFrente(ctx, args);
      return flattenResult(r);
    }
    case "create_frente": {
      const r = await mcpCreateFrente(ctx, args);
      return flattenResult(r);
    }
    case "update_frente": {
      const r = await mcpUpdateFrente(ctx, args);
      return flattenResult(r);
    }
    case "archive_frente": {
      const r = await mcpArchiveFrente(ctx, args);
      return flattenResult(r);
    }
    case "list_task_statuses": {
      const r = await mcpListTaskStatuses(ctx.supabase);
      return r.ok ? r : { ok: false, error: r.message };
    }
    case "list_tasks": {
      const r = await mcpListTasks(ctx.supabase, args);
      return r.ok ? { ok: true, tasks: r.tasks } : { ok: false, error: r.message };
    }
    case "list_activity_events": {
      const r = await mcpListActivityEvents(ctx.supabase, args);
      return r.ok ? { ok: true, events: r.events } : { ok: false, error: r.message };
    }
    case "get_task": {
      const r = await mcpGetTask(ctx.supabase, args);
      return r.ok ? { ok: true, task: r.task } : { ok: false, error: r.message };
    }
    case "create_task": {
      const r = await mcpCreateDeliveryTask(ctx.supabase, args);
      return r.ok ? r : { ok: false, error: r.message };
    }
    case "create_area_task": {
      const r = await mcpCreateAreaTask(ctx.supabase, args);
      return r.ok ? r : { ok: false, error: r.message };
    }
    case "register_design_delivery_version": {
      const r = await mcpRegisterDesignDeliveryVersion(ctx.supabase, args);
      return r.ok ? r : { ok: false, error: r.message };
    }

    case "update_task": {
      const r = await mcpUpdateTask(ctx.supabase, args);
      if (r.ok) return r;
      return r.notFound
        ? { ok: false, error: r.message, code: "not_found" }
        : { ok: false, error: r.message };
    }
    case "delete_task": {
      return flattenResult(await mcpDeleteTask(ctx, args));
    }
    case "change_task_status": {
      const r = await mcpChangeTaskStatus(ctx.supabase, args);
      return r.ok ? r : { ok: false, error: r.message, ...(r.notFound ? { code: "not_found" } : {}) };
    }
    case "add_task_comment": {
      const r = await mcpAddTaskComment(ctx.supabase, args, ctx.callerUserId);
      return r;
    }
    case "send_task_whatsapp_charge": {
      const r = await mcpSendTaskWhatsAppCharge(args);
      return r.ok
        ? { ok: true, data: { sent: r.sent, skipped: r.skipped, failed: r.failed } }
        : { ok: false, error: r.message, ...(r.notFound ? { notFound: true } : {}) };
    }
    case "send_person_overdue_whatsapp_charge": {
      const r = await mcpSendPersonOverdueWhatsAppCharge(args);
      return r.ok
        ? {
            ok: true,
            data: { template: r.template, skipped: r.skipped ?? false },
          }
        : { ok: false, error: r.message };
    }
    case "send_all_overdue_whatsapp_charges": {
      const r = await mcpSendAllOverdueWhatsAppCharges(args);
      return r.ok
        ? {
            ok: true,
            data: {
              persons: r.persons,
              sent: r.sent,
              skipped: r.skipped,
              failed: r.failed,
            },
          }
        : { ok: false, error: r.message };
    }
    case "list_persons": {
      const r = await mcpListPersons(ctx, args);
      return flattenResult(r);
    }
    case "create_person": {
      const r = await mcpCreatePerson(ctx, args);
      return flattenResult(r);
    }
    case "get_person": {
      return flattenResult(await mcpGetPerson(ctx, args));
    }
    case "update_person": {
      return flattenResult(await mcpUpdatePerson(ctx, args));
    }
    case "archive_person": {
      return flattenResult(await mcpArchivePerson(ctx, args));
    }
    case "list_meetings": {
      const r = await mcpListMeetings(ctx, args);
      return flattenResult(r);
    }
    case "create_meeting": {
      const r = await mcpCreateMeeting(ctx, args);
      return flattenResult(r);
    }
    case "get_meeting": {
      return flattenResult(await mcpGetMeeting(ctx, args));
    }
    case "update_meeting": {
      return flattenResult(await mcpUpdateMeeting(ctx, args));
    }
    case "list_decisions": {
      const r = await mcpListDecisions(ctx, args);
      return flattenResult(r);
    }
    case "create_decision": {
      const r = await mcpCreateDecision(ctx, args);
      return flattenResult(r);
    }
    case "get_decision": {
      return flattenResult(await mcpGetDecision(ctx, args));
    }
    case "update_decision": {
      return flattenResult(await mcpUpdateDecision(ctx, args));
    }
    case "get_operation_briefing": {
      const r = await mcpGetOperationBriefing(ctx, args);
      return flattenResult(r);
    }
    case "upsert_operation_briefing": {
      const r = await mcpUpsertOperationBriefing(ctx, args);
      return flattenResult(r);
    }
    case "list_service_products": {
      const r = await mcpListServiceProducts(ctx, args);
      return flattenResult(r);
    }
    case "list_villains": {
      const r = await mcpListCatalogVillains(ctx);
      return flattenResult(r);
    }
    case "list_quick_win_catalog": {
      const r = await mcpListQuickWinCatalog(ctx);
      return flattenResult(r);
    }
    case "list_task_templates": {
      const r = await mcpListTaskTemplates(ctx.supabase, args);
      return flattenResult(r);
    }
    case "get_task_template": {
      const r = await mcpGetTaskTemplate(ctx.supabase, args);
      return flattenResult(r);
    }
    case "create_task_template": {
      const r = await mcpCreateTaskTemplate(ctx, args);
      return flattenResult(r);
    }
    case "apply_task_template": {
      const r = await mcpApplyTaskTemplate(ctx, args);
      return flattenResult(r);
    }
    case "list_attachments": {
      const r = await mcpListAttachments(ctx, args);
      return flattenResult(r);
    }
    case "upload_attachment": {
      const r = await mcpUploadAttachment(ctx, args);
      return flattenResult(r);
    }
    case "get_attachment_download_url": {
      const r = await mcpGetAttachmentDownloadUrl(ctx, args);
      return flattenResult(r);
    }
    case "create_service_product": {
      return flattenResult(await mcpCreateServiceProduct(ctx, args));
    }
    case "update_service_product": {
      return flattenResult(await mcpUpdateServiceProduct(ctx, args));
    }
    case "archive_service_product": {
      return flattenResult(await mcpArchiveServiceProduct(ctx, args));
    }
    case "restore_service_product": {
      return flattenResult(await mcpRestoreServiceProduct(ctx, args));
    }
    case "create_quick_win_catalog_item": {
      return flattenResult(await mcpCreateQuickWinCatalogItem(ctx, args));
    }
    case "archive_quick_win_catalog_item": {
      return flattenResult(await mcpArchiveQuickWinCatalogItem(ctx, args));
    }
    case "restore_quick_win_catalog_item": {
      return flattenResult(await mcpRestoreQuickWinCatalogItem(ctx, args));
    }
    case "list_allocations": {
      return flattenResult(await mcpListAllocations(ctx, args));
    }
    case "create_allocation": {
      return flattenResult(await mcpCreateAllocation(ctx, args));
    }
    case "update_allocation": {
      return flattenResult(await mcpUpdateAllocation(ctx, args));
    }
    case "get_allocation": {
      return flattenResult(await mcpGetAllocation(ctx, args));
    }
    case "end_allocation": {
      return flattenResult(await mcpEndAllocation(ctx, args));
    }
    case "list_quick_wins": {
      return flattenResult(await mcpListQuickWins(ctx, args));
    }
    case "create_quick_win": {
      return flattenResult(await mcpCreateQuickWin(ctx, args));
    }
    case "get_quick_win": {
      return flattenResult(await mcpGetQuickWin(ctx, args));
    }
    case "update_quick_win": {
      return flattenResult(await mcpUpdateQuickWin(ctx, args));
    }
    case "list_sla_incidents": {
      return flattenResult(await mcpListSlaIncidents(ctx, args));
    }
    case "create_sla_incident": {
      return flattenResult(await mcpCreateSlaIncident(ctx, args));
    }
    case "update_sla_incident": {
      return flattenResult(await mcpUpdateSlaIncident(ctx, args));
    }
    case "list_operation_ntfy_topics": {
      return flattenResult(await mcpListOperationNtfyTopics(ctx, args));
    }
    case "create_operation_ntfy_topic": {
      return flattenResult(await mcpCreateOperationNtfyTopic(ctx, args));
    }
    case "delete_operation_ntfy_topic": {
      return flattenResult(await mcpDeleteOperationNtfyTopic(ctx, args));
    }
    case "list_ntfy_unmapped_alerts": {
      return flattenResult(await mcpListNtfyUnmappedAlerts(ctx, args));
    }
    case "list_task_webhook_destinations": {
      return flattenResult(await mcpListTaskWebhookDestinations(ctx));
    }
    case "create_task_webhook_destination": {
      return flattenResult(await mcpCreateTaskWebhookDestination(ctx, args));
    }
    case "update_task_webhook_destination": {
      return flattenResult(await mcpUpdateTaskWebhookDestination(ctx, args));
    }
    case "test_task_webhook_destination": {
      return flattenResult(await mcpTestTaskWebhookDestination(ctx, args));
    }
    case "list_task_webhook_deliveries": {
      return flattenResult(await mcpListTaskWebhookDeliveries(ctx, args));
    }
    case "list_operation_costs": {
      return flattenResult(await mcpListOperationCosts(ctx, args));
    }
    case "get_operation_monthly_costs": {
      return flattenResult(await mcpGetOperationMonthlyCosts(ctx, args));
    }
    case "create_operation_cost": {
      return flattenResult(await mcpCreateOperationCost(ctx, args));
    }
    case "update_operation_cost": {
      return flattenResult(await mcpUpdateOperationCost(ctx, args));
    }
    case "activate_partner_commission_rules_v2": {
      return flattenResult(
        await mcpActivatePartnerCommissionRulesV2(ctx, args),
      );
    }
    case "end_operation_cost": {
      return flattenResult(await mcpEndOperationCost(ctx, args));
    }
    case "void_operation_cost": {
      return flattenResult(await mcpVoidOperationCost(ctx, args));
    }
    case "delete_operation_cost": {
      return flattenResult(await mcpDeleteOperationCost(ctx, args));
    }
    case "list_meeting_agenda_items": {
      return flattenResult(await mcpListMeetingAgendaItems(ctx, args));
    }
    case "add_meeting_agenda_item": {
      return flattenResult(await mcpAddMeetingAgendaItem(ctx, args));
    }
    case "update_meeting_agenda_item": {
      return flattenResult(await mcpUpdateMeetingAgendaItem(ctx, args));
    }
    case "list_meeting_next_steps": {
      return flattenResult(await mcpListMeetingNextSteps(ctx, args));
    }
    case "add_meeting_next_step": {
      return flattenResult(await mcpAddMeetingNextStep(ctx, args));
    }
    case "update_meeting_next_step": {
      return flattenResult(await mcpUpdateMeetingNextStep(ctx, args));
    }
    case "promote_meeting_next_step_to_task": {
      return flattenResult(await mcpPromoteMeetingNextStepToTask(ctx, args));
    }
    case "list_operation_risk_blockers": {
      return flattenResult(await mcpListOperationRiskBlockers(ctx, args));
    }
    case "create_operation_risk_blocker": {
      return flattenResult(await mcpCreateOperationRiskBlocker(ctx, args));
    }
    case "update_operation_risk_blocker": {
      return flattenResult(await mcpUpdateOperationRiskBlocker(ctx, args));
    }
    case "list_operation_villains": {
      return flattenResult(await mcpListOperationVillains(ctx, args));
    }
    case "assign_operation_villain": {
      return flattenResult(await mcpAssignOperationVillain(ctx, args));
    }
    case "update_operation_villain": {
      return flattenResult(await mcpUpdateOperationVillain(ctx, args));
    }
    case "list_operation_comments": {
      return flattenResult(await mcpListOperationComments(ctx, args));
    }
    case "add_operation_comment": {
      return flattenResult(await mcpAddOperationComment(ctx, args));
    }
    case "update_operation_comment": {
      return flattenResult(await mcpUpdateOperationComment(ctx, args));
    }
    case "get_client_diagnostic": {
      return flattenResult(await mcpGetClientDiagnostic(ctx, args));
    }
    case "upsert_client_diagnostic": {
      return flattenResult(await mcpUpsertClientDiagnostic(ctx, args));
    }
    case "save_management_diagnostic": {
      return flattenResult(await mcpSaveManagementDiagnostic(ctx, args));
    }
    default:
      return { ok: false, error: `Ferramenta desconhecida: ${toolName}` };
  }
}

export function mcpIdempotencyScope(toolName: string): string | null {
  if (!idempotencyKeyFromArgs({ idempotency_key: "x" })) return null;
  return toolName;
}
