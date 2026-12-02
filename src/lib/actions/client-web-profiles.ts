"use server";

import { revalidatePath } from "next/cache";
import {
  type ActionResult,
  dbErr,
  err,
  ok,
} from "@/lib/actions/_types";
import { requireAdminAction, requireUserAction } from "@/lib/auth/server";
import { createServer } from "@/lib/db/client";
import {
  clientWebProfileCreateSchema,
  clientWebProfileUpdateSchema,
} from "@/lib/validators/client-web-profile";

function parseBody(formData: FormData) {
  return {
    kind: ((formData.get("kind") as string | null) ?? "").trim(),
    url: ((formData.get("url") as string | null) ?? "").trim(),
    label: ((formData.get("label") as string | null) ?? "").trim(),
  };
}

export async function createClientWebProfileAction(
  clientId: string,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUserAction();
  if (!user.ok) return user;
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const parsed = clientWebProfileCreateSchema.safeParse({
    client_id: clientId,
    ...parseBody(formData),
  });
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return err(
      first?.message ?? "Dados inválidos.",
      `validation_${String(first?.path[0] ?? "validation")}`,
    );
  }

  const supabase = await createServer();
  const { data, error } = await supabase
    .from("client_web_profiles")
    .insert({
      client_id: parsed.data.client_id,
      kind: parsed.data.kind,
      url: parsed.data.url,
      label: parsed.data.label ?? null,
    })
    .select("id")
    .single();
  if (error) return dbErr(error, "createClientWebProfileAction");
  if (!data) return err("Falha ao criar.", "no_data");
  revalidatePath(`/clients/${clientId}/dados`);
  return ok({ id: data.id });
}

export async function updateClientWebProfileAction(
  profileId: string,
  clientId: string,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUserAction();
  if (!user.ok) return user;
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const parsed = clientWebProfileUpdateSchema.safeParse({
    profile_id: profileId,
    ...parseBody(formData),
  });
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return err(
      first?.message ?? "Dados inválidos.",
      `validation_${String(first?.path[0] ?? "validation")}`,
    );
  }

  const supabase = await createServer();
  const { error } = await supabase
    .from("client_web_profiles")
    .update({
      kind: parsed.data.kind,
      url: parsed.data.url,
      label: parsed.data.label ?? null,
    })
    .eq("id", parsed.data.profile_id)
    .eq("client_id", clientId);
  if (error) return dbErr(error, "updateClientWebProfileAction");
  revalidatePath(`/clients/${clientId}/dados`);
  return ok({ id: parsed.data.profile_id });
}

export async function archiveClientWebProfileAction(
  profileId: string,
  clientId: string,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUserAction();
  if (!user.ok) return user;
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const supabase = await createServer();
  const { error } = await supabase
    .from("client_web_profiles")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", profileId)
    .eq("client_id", clientId)
    .is("archived_at", null);
  if (error) return dbErr(error, "archiveClientWebProfileAction");
  revalidatePath(`/clients/${clientId}/dados`);
  return ok({ id: profileId });
}

export async function restoreClientWebProfileAction(
  profileId: string,
  clientId: string,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUserAction();
  if (!user.ok) return user;
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const supabase = await createServer();
  const { error } = await supabase
    .from("client_web_profiles")
    .update({ archived_at: null })
    .eq("id", profileId)
    .eq("client_id", clientId);
  if (error) return dbErr(error, "restoreClientWebProfileAction");
  revalidatePath(`/clients/${clientId}/dados`);
  return ok({ id: profileId });
}