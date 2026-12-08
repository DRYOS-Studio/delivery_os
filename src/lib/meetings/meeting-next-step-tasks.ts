import type { Database } from "@/lib/db/types";
import type { SupabaseClient } from "@supabase/supabase-js";

export type MeetingNextStepAutoWarning = {
  nextStepId: string;
  code: "no_frente" | "ambiguous_frente" | "empty_description";
  message: string;
};

type PersonKind = Database["public"]["Enums"]["person_kind"];

export function appendExternalAssigneeNote(
  description: string,
  assigneeName: string,
): string {
  const suffix = `Responsável: ${assigneeName} (cliente)`;
  if (description.includes(suffix)) return description;
  const sep = description.trim().length > 0 ? "\n\n" : "";
  return `${description.trim()}${sep}${suffix}`;
}

export function buildTaskTitleAndBody(description: string): {
  title: string;
  description: string | null;
} {
  const trimmed = description.trim();
  return {
    title: trimmed.slice(0, 200),
    description: trimmed.length > 200 ? trimmed : null,
  };
}

export async function resolveFrenteIdForNextStep(
  supabase: SupabaseClient<Database>,
  operationId: string,
  explicitFrenteId: string | null,
): Promise<
  | { ok: true; frenteId: string }
  | { ok: false; reason: "none" | "ambiguous" }
> {
  if (explicitFrenteId) {
    const { data: frente, error } = await supabase
      .from("frentes")
      .select("id, operation_id, archived_at")
      .eq("id", explicitFrenteId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (
      !frente ||
      frente.archived_at ||
      frente.operation_id !== operationId
    ) {
      return { ok: false, reason: "none" };
    }
    return { ok: true, frenteId: frente.id };
  }

  const { data: frentes, error: listErr } = await supabase
    .from("frentes")
    .select("id")
    .eq("operation_id", operationId)
    .is("archived_at", null)
    .order("name", { ascending: true });
  if (listErr) throw new Error(listErr.message);
  const ids = (frentes ?? []).map((f) => f.id);
  if (ids.length === 1) return { ok: true, frenteId: ids[0]! };
  if (ids.length === 0) return { ok: false, reason: "none" };
  return { ok: false, reason: "ambiguous" };
}

async function loadAssignee(
  supabase: SupabaseClient<Database>,
  personId: string,
): Promise<{ id: string; name: string; kind: PersonKind } | null> {
  const { data, error } = await supabase
    .from("persons")
    .select("id, name, kind")
    .eq("id", personId)
    .is("archived_at", null)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ?? null;
}

export type PromoteNextStepInput = {
  nextStepId: string;
  meetingId: string;
  operationId: string;
  description: string;
  dueDate: string | null;
  assigneePersonId: string | null;
  explicitFrenteId: string | null;
  existingTaskId: string | null;
};

export type PromoteNextStepResult =
  | { ok: true; taskId: string; frenteId: string; assigneeSkippedExternal: boolean }
  | { ok: false; reason: "already_linked" | "no_frente" | "ambiguous_frente" | "empty" };

export type PromoteStepArgs = {
  title: string;
  description: string | null;
  assigneePersonId: string | null;
  fallbackTitle: string | null;
  fallbackDescription: string | null;
  assigneeSkippedExternal: boolean;
};

/**
 * Texto e responsável calculados no TS (o SQL não recalcula regra de texto).
 * Interno: vai como `assigneePersonId`; o SQL só o insere quando a chamada criou a
 * tarefa (rc = 1). Os campos `fallback*` carregam a nota aplicada se esse INSERT falhar.
 * Externo: a nota já vai no corpo e não há responsável a inserir.
 */
export function buildPromoteStepArgs(
  desc: string,
  person: { id: string; name: string; kind: PersonKind } | null,
): PromoteStepArgs {
  let body = desc;
  let assigneePersonId: string | null = null;
  let fallbackTitle: string | null = null;
  let fallbackDescription: string | null = null;
  let assigneeSkippedExternal = false;

  if (person?.kind === "internal") {
    assigneePersonId = person.id;
  } else if (person?.kind === "external") {
    body = appendExternalAssigneeNote(body, person.name);
    assigneeSkippedExternal = true;
  }

  const { title, description } = buildTaskTitleAndBody(body);
  if (assigneePersonId && person) {
    const enriched = appendExternalAssigneeNote(description ?? body, person.name);
    const rebuilt = buildTaskTitleAndBody(enriched);
    fallbackTitle = rebuilt.title;
    fallbackDescription =
      rebuilt.description ?? (enriched.length > 200 ? enriched : null);
  }
  return {
    title,
    description,
    assigneePersonId,
    fallbackTitle,
    fallbackDescription,
    assigneeSkippedExternal,
  };
}

export type PromoteStepCaller = "legado" | "participante";

export async function promoteMeetingNextStepToTask(
  supabase: SupabaseClient<Database>,
  input: PromoteNextStepInput,
  caller: PromoteStepCaller = "legado",
): Promise<PromoteNextStepResult> {
  if (input.existingTaskId) {
    return { ok: false, reason: "already_linked" };
  }
  const desc = input.description.trim();
  if (!desc || desc === "—") {
    return { ok: false, reason: "empty" };
  }

  const person = input.assigneePersonId
    ? await loadAssignee(supabase, input.assigneePersonId)
    : null;
  const args = buildPromoteStepArgs(desc, person);

  // UMA chamada: reserva + tarefa (+ responsável quando rc = 1) + vínculo, numa transação (RLS do usuário).
  const { data, error } = await supabase.rpc("promote_step", {
    p_step: input.nextStepId,
    p_caller: caller,
    p_explicit_frente: input.explicitFrenteId,
    p_title: args.title,
    p_description: args.description,
    p_assignee: args.assigneePersonId,
    p_fallback_title: args.fallbackTitle,
    p_fallback_description: args.fallbackDescription,
  });
  if (error) throw new Error(error.message);
  const res = data as {
    ok?: boolean;
    reason?: string;
    task_id?: string;
    frente_id?: string;
    assignee_skipped?: boolean;
  } | null;
  if (!res) throw new Error("Falha ao criar tarefa.");

  if (!res.ok) {
    switch (res.reason) {
      case "no_frente":
      case "ambiguous_frente":
      case "empty":
        return { ok: false, reason: res.reason };
      default:
        // already_linked, ponte_divergente, rx_*: recusa existente (mensagem visível de hoje)
        return { ok: false, reason: "already_linked" };
    }
  }
  if (!res.task_id || !res.frente_id) throw new Error("Falha ao criar tarefa.");

  return {
    ok: true,
    taskId: res.task_id,
    frenteId: res.frente_id,
    assigneeSkippedExternal:
      args.assigneeSkippedExternal || res.assignee_skipped === true,
  };
}

type NextStepRow = {
  id: string;
  description: string;
  due_date: string | null;
  task_id: string | null;
  assignee_person_id: string | null;
  frente_id: string | null;
};

export async function syncAutoTasksForMeeting(
  supabase: SupabaseClient<Database>,
  meetingId: string,
): Promise<{
  createdTaskIds: string[];
  warnings: MeetingNextStepAutoWarning[];
}> {
  const { data: meeting, error: mErr } = await supabase
    .from("meetings")
    .select("id, operation_id, auto_create_tasks_from_next_steps")
    .eq("id", meetingId)
    .maybeSingle();
  if (mErr) throw new Error(mErr.message);
  if (!meeting) throw new Error("Reunião não encontrada.");
  if (meeting.auto_create_tasks_from_next_steps === false) {
    return { createdTaskIds: [], warnings: [] };
  }

  const { data: steps, error: sErr } = await supabase
    .from("meeting_agenda_next_steps")
    .select(
      "id, description, due_date, task_id, assignee_person_id, frente_id",
    )
    .eq("meeting_id", meetingId)
    .order("sort_order", { ascending: true });
  if (sErr) throw new Error(sErr.message);

  const createdTaskIds: string[] = [];
  const warnings: MeetingNextStepAutoWarning[] = [];

  for (const step of (steps ?? []) as NextStepRow[]) {
    if (step.task_id) continue;
    const result = await promoteMeetingNextStepToTask(supabase, {
      nextStepId: step.id,
      meetingId: meeting.id,
      operationId: meeting.operation_id,
      description: step.description,
      dueDate: step.due_date,
      assigneePersonId: step.assignee_person_id,
      explicitFrenteId: step.frente_id,
      existingTaskId: null,
    });
    if (result.ok) {
      createdTaskIds.push(result.taskId);
      continue;
    }
    if (result.reason === "already_linked" || result.reason === "empty") {
      continue;
    }
    if (result.reason === "ambiguous_frente") {
      warnings.push({
        nextStepId: step.id,
        code: "ambiguous_frente",
        message:
          "Várias frentes na operação — selecione uma frente no passo ou promova manualmente.",
      });
    } else if (result.reason === "no_frente") {
      warnings.push({
        nextStepId: step.id,
        code: "no_frente",
        message:
          "Nenhuma frente ativa — defina a frente no passo ou promova manualmente.",
      });
    }
  }

  return { createdTaskIds, warnings };
}
