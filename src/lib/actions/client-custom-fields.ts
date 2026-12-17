"use server";

import { revalidatePath } from "next/cache";
import { type ActionResult, dbErr, err, ok } from "@/lib/actions/_types";
import { requireAdminAction } from "@/lib/auth/server";
import { validateCustomFieldMap } from "@/lib/client-custom-fields/value";
import { createServer } from "@/lib/db/client";
import {
  listActiveClientCustomFieldDefinitions,
  patchClientCustomFieldValuesAdmin,
  upsertClientCustomFieldValuesAdmin,
} from "@/lib/db/queries/client-custom-fields";
import type { Database, Json } from "@/lib/db/types";

type DefinitionUpdate =
  Database["public"]["Tables"]["client_custom_field_definitions"]["Update"];
import {
  clientCustomFieldDefinitionCreateSchema,
  clientCustomFieldDefinitionUpdateSchema,
} from "@/lib/validators/client-custom-field";

export async function createClientCustomFieldDefinitionAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const parsed = clientCustomFieldDefinitionCreateSchema.safeParse(input);
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.", "validation_failed");
  }

  const d = parsed.data;
  const supabase = await createServer();
  const { data, error } = await supabase
    .from("client_custom_field_definitions")
    .insert({
      field_key: d.field_key,
      label: d.label,
      field_type: d.field_type,
      options: d.options ? (d.options as Json) : null,
      sort_order: d.sort_order ?? 0,
      is_required: d.is_required ?? false,
      visible_to_members: d.visible_to_members ?? false,
      show_in_registration: d.show_in_registration ?? false,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      return err("Já existe campo com essa chave.", "validation_failed");
    }
    return dbErr(error, "createClientCustomFieldDefinitionAction");
  }
  if (!data) return err("Falha ao criar campo.", "no_data");

  revalidatePath("/admin/client-fields");
  return ok({ id: data.id });
}

export async function updateClientCustomFieldDefinitionAction(
  id: string,
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const parsed = clientCustomFieldDefinitionUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? "Dados inválidos.", "validation_failed");
  }

  const d = parsed.data;
  const patch: DefinitionUpdate = {};
  if (d.label !== undefined) patch.label = d.label;
  if (d.options !== undefined) patch.options = d.options as Json;
  if (d.sort_order !== undefined) patch.sort_order = d.sort_order;
  if (d.is_required !== undefined) patch.is_required = d.is_required;
  if (d.visible_to_members !== undefined) patch.visible_to_members = d.visible_to_members;
  if (d.show_in_registration !== undefined) {
    patch.show_in_registration = d.show_in_registration;
  }

  if (Object.keys(patch).length === 0) {
    return err("Nada para atualizar.", "validation_failed");
  }

  const supabase = await createServer();
  const { error } = await supabase
    .from("client_custom_field_definitions")
    .update(patch)
    .eq("id", id);

  if (error) return dbErr(error, "updateClientCustomFieldDefinitionAction");

  revalidatePath("/admin/client-fields");
  return ok({ id });
}

export async function archiveClientCustomFieldDefinitionAction(
  id: string,
  archived: boolean,
): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const supabase = await createServer();
  const { error } = await supabase
    .from("client_custom_field_definitions")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", id);

  if (error) return dbErr(error, "archiveClientCustomFieldDefinitionAction");

  revalidatePath("/admin/client-fields");
  return ok({ id });
}

export async function saveClientCustomFieldValuesAction(
  clientId: string,
  rawMap: Record<string, unknown>,
): Promise<ActionResult<{ client_id: string }>> {
  const admin = await requireAdminAction();
  if (!admin.ok) return admin;

  const definitions = await listActiveClientCustomFieldDefinitions();
  const validated = validateCustomFieldMap(definitions, rawMap);
  if (!validated.ok) return err(validated.error, "validation_failed");

  try {
    await upsertClientCustomFieldValuesAdmin(
      clientId,
      validated.byDefinitionId,
      definitions,
    );
  } catch (e) {
    const message = e instanceof Error ? e.message : "Falha ao salvar campos.";
    return err(message, "db_error");
  }

  revalidatePath(`/clients/${clientId}`);
  revalidatePath(`/clients/${clientId}/dados`);
  revalidatePath(`/clients/${clientId}/edit`);
  return ok({ client_id: clientId });
}