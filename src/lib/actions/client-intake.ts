"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, dbErr, err, ok } from "@/lib/actions/_types";
import { requireAdminAction } from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";
import {
  clearInviteNegotiationPause,
  formatInviteNegotiationPauseNote,
} from "@/lib/client-intake/invite-pause";
import { z } from "zod";

const reasonSchema = z
  .string()
  .trim()
  .min(3, "Descreva o motivo em pelo menos 3 caracteres.")
  .max(500, "Máximo 500 caracteres.");

export async function holdClientIntakeScheduleAction(
  clientId: string,
  reason: string,
): Promise<ActionResult<{ id: string }>> {
  const adminResult = await requireAdminAction();
  if (!adminResult.ok) return adminResult;

  const parsed = reasonSchema.safeParse(reason);
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Motivo inválido.", "validation_failed");
  }

  const supabase = await createServer();
  const { error } = await supabase
    .from("clients")
    .update({
      intake_hold_reason: parsed.data,
      intake_held_at: new Date().toISOString(),
    })
    .eq("id", clientId)
    .is("archived_at", null);

  if (error) return dbErr(error, "holdClientIntakeScheduleAction");
  revalidatePath("/clients/registration-invites");
  revalidatePath(`/clients/${clientId}/entrada`);
  return ok({ id: clientId });
}

export async function resumeClientIntakeScheduleAction(
  clientId: string,
): Promise<ActionResult<{ id: string }>> {
  const adminResult = await requireAdminAction();
  if (!adminResult.ok) return adminResult;

  const supabase = await createServer();
  const { error } = await supabase
    .from("clients")
    .update({
      intake_hold_reason: null,
      intake_held_at: null,
    })
    .eq("id", clientId);

  if (error) return dbErr(error, "resumeClientIntakeScheduleAction");
  revalidatePath("/clients/registration-invites");
  revalidatePath(`/clients/${clientId}/entrada`);
  return ok({ id: clientId });
}