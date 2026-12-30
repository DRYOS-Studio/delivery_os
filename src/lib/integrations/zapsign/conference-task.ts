import type { SupabaseClient } from "@supabase/supabase-js";
import { CONFERENCE_ASSIGNEE_PERSON_NAME } from "@/lib/integrations/zapsign/config";
import { DRYOS_INTERNAL_CLIENT_SLUG } from "@/lib/client-financial/dryos-internal-client";
import type { Database } from "@/lib/db/types";
import { calendarDateInTimeZone, TASKS_TIME_ZONE } from "@/lib/tasks/due-badge";

type Db = SupabaseClient<Database>;

const LOG_PREFIX = "zapsign_conference_task";

function addCalendarDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map((n) => Number(n));
  const dt = new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export async function ensureJonConferenceTaskForSignedContract(
  supabase: Db,
  params: { clientId: string; clientLabel: string; contractId: string },
): Promise<void> {
  const { data: jon } = await supabase
    .from("persons")
    .select("id")
    .eq("kind", "internal")
    .eq("name", CONFERENCE_ASSIGNEE_PERSON_NAME)
    .is("archived_at", null)
    .maybeSingle();
  if (!jon) {
    console.error(
      `${LOG_PREFIX}: pessoa interna "${CONFERENCE_ASSIGNEE_PERSON_NAME}" não encontrada ou arquivada — tarefa de conferência não criada.`,
    );
    return;
  }

  const { data: dryosClient } = await supabase
    .from("clients")
    .select("id")
    .eq("slug", DRYOS_INTERNAL_CLIENT_SLUG)
    .is("archived_at", null)
    .maybeSingle();
  if (!dryosClient) {
    console.error(
      `${LOG_PREFIX}: cliente interno slug "${DRYOS_INTERNAL_CLIENT_SLUG}" não encontrado — tarefa de conferência não criada.`,
    );
    return;
  }

  const { data: operation } = await supabase
    .from("operations")
    .select("id")
    .eq("client_id", dryosClient.id)
    .eq("is_delivery", false)
    .is("archived_at", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!operation) {
    console.error(
      `${LOG_PREFIX}: operação interna (is_delivery=false) do cliente "${DRYOS_INTERNAL_CLIENT_SLUG}" não encontrada — tarefa de conferência não criada.`,
    );
    return;
  }

  const { data: area } = await supabase
    .from("areas")
    .select("id")
    .eq("slug", "financeiro")
    .maybeSingle();
  if (!area) {
    console.error(
      `${LOG_PREFIX}: área "financeiro" não encontrada — tarefa de conferência não criada.`,
    );
    return;
  }

  const title = `Conferir contrato e cobranças — ${params.clientLabel}`;
  const { data: existing } = await supabase
    .from("tasks")
    .select("id")
    .eq("operation_id", operation.id)
    .eq("area_id", area.id)
    .ilike("description", `%${params.contractId}%`)
    .limit(1)
    .maybeSingle();
  if (existing) return;

  const today = calendarDateInTimeZone(new Date(), TASKS_TIME_ZONE);
  const dueDate = addCalendarDays(today, 3);

  const { data: task, error: insErr } = await supabase
    .from("tasks")
    .insert({
      operation_id: operation.id,
      area_id: area.id,
      frente_id: null,
      title,
      description: `Contrato vigente via ZapSign (id ${params.contractId}). Conferir aderência com cobranças antes de liberar operação do cliente.`,
      status: "todo",
      due_date: dueDate,
      tags: ["contrato", "entrada-cliente"],
    })
    .select("id")
    .single();
  if (insErr || !task) {
    console.error(`${LOG_PREFIX}: falha ao inserir tarefa — ${insErr?.message ?? "sem id"}`);
    return;
  }

  await supabase.from("task_assignees").insert({
    task_id: task.id,
    person_id: jon.id,
  });
}