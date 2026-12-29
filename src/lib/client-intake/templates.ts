import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import {
  INTAKE_TASK_TEMPLATE_DEFAULT_NAME,
  INTAKE_TASK_TEMPLATE_REVENUE_OPS_NAME,
} from "@/lib/client-intake/constants";

export async function resolveIntakeTemplateId(
  supabase: SupabaseClient<Database>,
  which: "default" | "revenue_ops" = "default",
): Promise<string | null> {
  const preferred =
    which === "revenue_ops"
      ? INTAKE_TASK_TEMPLATE_REVENUE_OPS_NAME
      : INTAKE_TASK_TEMPLATE_DEFAULT_NAME;
  const { data: exactRow, error: exactErr } = await supabase
    .from("task_templates")
    .select("id")
    .is("archived_at", null)
    .eq("name", preferred)
    .maybeSingle();
  if (exactErr) throw new Error(`resolveIntakeTemplateId: ${exactErr.message}`);
  if (exactRow) return exactRow.id;

  const { data, error } = await supabase
    .from("task_templates")
    .select("id, name")
    .is("archived_at", null)
    .ilike("name", `%${which === "revenue_ops" ? "Revenue" : "sem estrutura"}%`)
    .limit(1);
  if (error) throw new Error(`resolveIntakeTemplateId: ${error.message}`);
  return data?.[0]?.id ?? null;
}

function isIntakeTemplateName(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    lower.includes("entrada") ||
    lower.includes(INTAKE_TASK_TEMPLATE_DEFAULT_NAME.toLowerCase())
  );
}

/** Inclui modelos arquivados para reconhecer aplicações antigas na fila. */
export async function listIntakeTemplateIdsForDetection(
  supabase: SupabaseClient<Database>,
): Promise<string[]> {
  const { data, error } = await supabase
    .from("task_templates")
    .select("id, name")
    .order("name", { ascending: true });
  if (error) throw new Error(`listIntakeTemplateIdsForDetection: ${error.message}`);
  return (data ?? []).filter((t) => isIntakeTemplateName(t.name)).map((t) => t.id);
}

export async function listActiveIntakeTemplateOptions(
  supabase: SupabaseClient<Database>,
): Promise<{ id: string; name: string }[]> {
  const { data, error } = await supabase
    .from("task_templates")
    .select("id, name")
    .is("archived_at", null)
    .order("name", { ascending: true });
  if (error) throw new Error(`listActiveIntakeTemplateOptions: ${error.message}`);
  return (data ?? [])
    .filter((t) => isIntakeTemplateName(t.name))
    .map((t) => ({ id: t.id, name: t.name }));
}