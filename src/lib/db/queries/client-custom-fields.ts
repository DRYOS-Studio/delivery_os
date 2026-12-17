import { createAdmin, createServer } from "@/lib/db/client";
import {
  jsonbToNativeValue,
  parseOptionsFromDb,
} from "@/lib/client-custom-fields/value";
import type { Json } from "@/lib/db/types";
import type {
  ClientCustomFieldDefinitionRow,
  ClientCustomFieldNativeValue,
} from "@/lib/validators/client-custom-field";

export type ClientCustomFieldValueEntry = {
  fieldKey: string;
  label: string;
  fieldType: ClientCustomFieldDefinitionRow["field_type"];
  visibleToMembers: boolean;
  value: ClientCustomFieldNativeValue | null;
};

function mapDefinitionRow(
  row: {
    id: string;
    field_key: string;
    label: string;
    field_type: ClientCustomFieldDefinitionRow["field_type"];
    options: Json | null;
    sort_order: number;
    is_required: boolean;
    visible_to_members: boolean;
    show_in_registration: boolean;
    archived_at: string | null;
  },
): ClientCustomFieldDefinitionRow {
  return {
    id: row.id,
    field_key: row.field_key,
    label: row.label,
    field_type: row.field_type,
    options: parseOptionsFromDb(row.options),
    sort_order: row.sort_order,
    is_required: row.is_required,
    visible_to_members: row.visible_to_members,
    show_in_registration: row.show_in_registration,
    archived_at: row.archived_at,
  };
}

export async function listClientCustomFieldDefinitionsForAdmin(
  options: { includeArchived?: boolean } = {},
): Promise<ClientCustomFieldDefinitionRow[]> {
  const supabase = await createServer();
  let q = supabase
    .from("client_custom_field_definitions")
    .select(
      "id, field_key, label, field_type, options, sort_order, is_required, visible_to_members, show_in_registration, archived_at",
    )
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (!options.includeArchived) {
    q = q.is("archived_at", null);
  }
  const { data, error } = await q;
  if (error) throw new Error(`listClientCustomFieldDefinitionsForAdmin: ${error.message}`);
  return (data ?? []).map(mapDefinitionRow);
}

export async function listActiveClientCustomFieldDefinitions(): Promise<
  ClientCustomFieldDefinitionRow[]
> {
  return listClientCustomFieldDefinitionsForAdmin({ includeArchived: false });
}

export async function listRegistrationCustomFieldDefinitionsAdmin(): Promise<
  ClientCustomFieldDefinitionRow[]
> {
  const admin = createAdmin();
  const { data, error } = await admin
    .from("client_custom_field_definitions")
    .select(
      "id, field_key, label, field_type, options, sort_order, is_required, visible_to_members, show_in_registration, archived_at",
    )
    .is("archived_at", null)
    .eq("show_in_registration", true)
    .order("sort_order", { ascending: true });
  if (error) {
    throw new Error(`listRegistrationCustomFieldDefinitionsAdmin: ${error.message}`);
  }
  return (data ?? []).map(mapDefinitionRow);
}

export async function getClientCustomFieldValuesMap(
  clientIds: string[],
): Promise<Map<string, Record<string, ClientCustomFieldNativeValue>>> {
  const result = new Map<string, Record<string, ClientCustomFieldNativeValue>>();
  if (clientIds.length === 0) return result;

  const supabase = await createServer();
  const { data: values, error: valErr } = await supabase
    .from("client_custom_field_values")
    .select("client_id, value, field_definition_id")
    .in("client_id", clientIds);
  if (valErr) throw new Error(`getClientCustomFieldValuesMap: ${valErr.message}`);
  if (!values?.length) {
    for (const id of clientIds) result.set(id, {});
    return result;
  }

  const defIds = [...new Set(values.map((v) => v.field_definition_id))];
  const { data: defs, error: defErr } = await supabase
    .from("client_custom_field_definitions")
    .select("id, field_key, field_type")
    .in("id", defIds);
  if (defErr) throw new Error(`getClientCustomFieldValuesMap.defs: ${defErr.message}`);

  const defById = new Map((defs ?? []).map((d) => [d.id, d]));

  for (const id of clientIds) {
    result.set(id, {});
  }
  for (const row of values) {
    const def = defById.get(row.field_definition_id);
    if (!def) continue;
    const native = jsonbToNativeValue(def.field_type, row.value);
    if (native === null) continue;
    const bucket = result.get(row.client_id) ?? {};
    bucket[def.field_key] = native;
    result.set(row.client_id, bucket);
  }
  return result;
}

export async function listClientCustomFieldEntriesForClient(
  clientId: string,
): Promise<ClientCustomFieldValueEntry[]> {
  const supabase = await createServer();
  const { data: defs, error: defErr } = await supabase
    .from("client_custom_field_definitions")
    .select(
      "id, field_key, label, field_type, options, sort_order, is_required, visible_to_members, show_in_registration, archived_at",
    )
    .is("archived_at", null)
    .order("sort_order", { ascending: true });
  if (defErr) {
    throw new Error(`listClientCustomFieldEntriesForClient: ${defErr.message}`);
  }

  const { data: values, error: valErr } = await supabase
    .from("client_custom_field_values")
    .select("field_definition_id, value")
    .eq("client_id", clientId);
  if (valErr) {
    throw new Error(`listClientCustomFieldEntriesForClient.values: ${valErr.message}`);
  }

  const byDef = new Map(
    (values ?? []).map((v) => [v.field_definition_id, v.value] as const),
  );

  return (defs ?? []).map((row) => {
    const def = mapDefinitionRow(row);
    const raw = byDef.get(def.id);
    const native =
      raw === undefined ? null : jsonbToNativeValue(def.field_type, raw);
    return {
      fieldKey: def.field_key,
      label: def.label,
      fieldType: def.field_type,
      visibleToMembers: def.visible_to_members,
      value: native,
    };
  });
}

export async function upsertClientCustomFieldValuesAdmin(
  clientId: string,
  byDefinitionId: Map<string, ClientCustomFieldNativeValue>,
  activeDefinitions: ClientCustomFieldDefinitionRow[],
): Promise<void> {
  const admin = createAdmin();
  const activeIds = new Set(activeDefinitions.map((d) => d.id));

  for (const [defId, value] of byDefinitionId) {
    if (!activeIds.has(defId)) {
      throw new Error("Campo personalizado inativo ou desconhecido.");
    }
    const { error } = await admin.from("client_custom_field_values").upsert(
      {
        client_id: clientId,
        field_definition_id: defId,
        value: value as Json,
      },
      { onConflict: "client_id,field_definition_id" },
    );
    if (error) throw new Error(error.message);
  }

  const cleared = activeDefinitions.filter((d) => !byDefinitionId.has(d.id));
  if (cleared.length > 0) {
    const { error } = await admin
      .from("client_custom_field_values")
      .delete()
      .eq("client_id", clientId)
      .in(
        "field_definition_id",
        cleared.map((c) => c.id),
      );
    if (error) throw new Error(error.message);
  }
}

/** Grava só chaves presentes no mapa — não apaga outros valores. */
export async function patchClientCustomFieldValuesAdmin(
  clientId: string,
  byDefinitionId: Map<string, ClientCustomFieldNativeValue | null>,
): Promise<void> {
  const admin = createAdmin();
  for (const [defId, value] of byDefinitionId) {
    if (value === null) {
      const { error } = await admin
        .from("client_custom_field_values")
        .delete()
        .eq("client_id", clientId)
        .eq("field_definition_id", defId);
      if (error) throw new Error(error.message);
      continue;
    }
    const { error } = await admin.from("client_custom_field_values").upsert(
      {
        client_id: clientId,
        field_definition_id: defId,
        value: value as Json,
      },
      { onConflict: "client_id,field_definition_id" },
    );
    if (error) throw new Error(error.message);
  }
}