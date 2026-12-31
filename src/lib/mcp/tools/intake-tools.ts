import {
  clientCanCreateOperationFromGate,
  intakeContractPipelineStage,
} from "@/lib/client-intake/contract-gate";
import { loadClientIntakeGateView } from "@/lib/db/queries/client-intake-gate";
import {
  mcpRequireAdmin,
  type McpHandlerContext,
  type McpToolResult,
} from "@/lib/mcp/tools/shared";
import { z } from "zod";

const intakeStatusArgs = z.object({
  client_id: z.string().uuid(),
});

export async function mcpGetClientIntakeStatus(
  ctx: McpHandlerContext,
  args: Record<string, unknown>,
): Promise<McpToolResult<Record<string, unknown>>> {
  const denied = await mcpRequireAdmin(ctx);
  if (denied) return denied;

  const parsed = intakeStatusArgs.safeParse(args);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "client_id inválido." };
  }

  const [{ data: client, error: clErr }, gateView] = await Promise.all([
    ctx.supabase
      .from("clients")
      .select("id, onboarding_d0, archived_at")
      .eq("id", parsed.data.client_id)
      .maybeSingle(),
    loadClientIntakeGateView(ctx.supabase, parsed.data.client_id),
  ]);

  if (clErr) return { ok: false, message: clErr.message };
  if (!client || client.archived_at) {
    return { ok: false, message: "Cliente não encontrado.", notFound: true };
  }

  const { data: activeOps } = await ctx.supabase
    .from("operations")
    .select("id")
    .eq("client_id", parsed.data.client_id)
    .is("archived_at", null)
    .limit(1);

  const hasActiveOperation = (activeOps ?? []).length > 0;
  const contractStage = intakeContractPipelineStage(gateView, hasActiveOperation);

  let intakeStage: string;
  if (contractStage === "contrato_pendente") {
    intakeStage = "contrato_pendente";
  } else if (contractStage === "aguardando_assinatura") {
    intakeStage = "aguardando_assinatura";
  } else if (!hasActiveOperation) {
    intakeStage = "aprovado_setup";
  } else {
    intakeStage = "operacao_criada";
  }

  return {
    ok: true,
    data: {
      client_id: parsed.data.client_id,
      in_contract_gate: gateView.inGate,
      can_create_operation: clientCanCreateOperationFromGate(gateView),
      manual_override_at: gateView.overrideAt,
      intake_stage: intakeStage,
      suggested_onboarding_d0: client.onboarding_d0,
      contracts: gateView.contracts.map((c) => ({
        id: c.id,
        status: c.status,
        status_changed_at: c.statusChangedAt,
        start_date: c.startDate,
        signature_status: c.signatureStatus ?? null,
      })),
    },
  };
}