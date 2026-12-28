import { createServer } from "@/lib/db/client";
import { isActiveStatus, type OperationStatus } from "@/lib/utils/operation-status";
import type { CatalogOfferGroup } from "@/lib/catalog/catalog-offer";

export type ClientIntakeContext = {
  clientId: string;
  clientName: string;
  onboardingD0: string | null;
  intakeHoldReason: string | null;
  operationId: string | null;
  frenteId: string | null;
  catalogGroup: CatalogOfferGroup | null;
};

export async function getClientIntakeContext(
  clientId: string,
): Promise<ClientIntakeContext | null> {
  const supabase = await createServer();
  const { data: client, error } = await supabase
    .from("clients")
    .select("id, name, onboarding_d0, intake_hold_reason, archived_at")
    .eq("id", clientId)
    .maybeSingle();
  if (error) throw new Error(`getClientIntakeContext.client: ${error.message}`);
  if (!client || client.archived_at) return null;

  const { data: ops, error: opErr } = await supabase
    .from("operations")
    .select("id, catalog_group, archived_at, status")
    .eq("client_id", clientId)
    .is("archived_at", null);
  if (opErr) throw new Error(`getClientIntakeContext.ops: ${opErr.message}`);

  const activeOp =
    (ops ?? []).find((o) => isActiveStatus(o.status as OperationStatus)) ?? null;

  let frenteId: string | null = null;
  if (activeOp) {
    const { data: frente, error: frErr } = await supabase
      .from("frentes")
      .select("id")
      .eq("operation_id", activeOp.id)
      .is("archived_at", null)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (frErr) throw new Error(`getClientIntakeContext.frente: ${frErr.message}`);
    frenteId = frente?.id ?? null;
  }

  return {
    clientId: client.id,
    clientName: client.name,
    onboardingD0: client.onboarding_d0,
    intakeHoldReason: client.intake_hold_reason,
    operationId: activeOp?.id ?? null,
    frenteId,
    catalogGroup: (activeOp?.catalog_group as CatalogOfferGroup | null) ?? null,
  };
}