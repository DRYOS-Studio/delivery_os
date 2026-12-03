"use server";

import { type ActionResult, err, ok } from "@/lib/actions/_types";
import { requireUserAction } from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Revisores elegíveis (id/nome) — a RPC recusa quem não pode escrever no escopo. */
export async function listDesignReviewersAction(
  operationId: string,
  areaId: string | null,
): Promise<ActionResult<Array<{ id: string; name: string }>>> {
  const user = await requireUserAction();
  if (!user.ok) return user;
  if (!UUID.test(operationId) || (areaId !== null && !UUID.test(areaId))) return err("Escopo inválido.", "validation_failed");
  const supabase = await createServer();
  const { data, error } = await supabase.rpc("list_design_reviewers", { p_operation_id: operationId, p_area_id: areaId });
  if (error) return err(error.code === "42501" ? "Sem permissão para escolher revisor nesta operação." : "Não foi possível carregar os revisores.", "forbidden");
  return ok(data ?? []);
}
