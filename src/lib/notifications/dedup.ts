import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import type { NotificationEvent } from "./types";

const DEFAULT_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Só envio aceito (2xx) conta: falha pode ser tentada de novo. */
export async function alreadySent(
  supabase: SupabaseClient<Database>,
  input: {
    operation_id: string;
    event_type: NotificationEvent;
    subject_id: string;
    windowMs?: number;
  },
): Promise<boolean> {
  const windowMs = input.windowMs ?? DEFAULT_WINDOW_MS;
  const since = new Date(Date.now() - windowMs).toISOString();

  const { data, error } = await supabase
    .from("notifications_log")
    .select("id")
    .eq("operation_id", input.operation_id)
    .eq("event_type", input.event_type)
    .eq("subject_id", input.subject_id)
    .gt("sent_at", since)
    .gte("response_status", 200)
    .lt("response_status", 300)
    .limit(1);

  if (error) {
    // Em caso de erro de leitura, assumir "não enviado" pra não silenciar
    // alertas reais. Pior caso: duplicação ocasional, mais visível que silêncio.
    return false;
  }

  return (data ?? []).length > 0;
}

/**
 * Remove os candidatos já entregues (2xx) nas últimas 24h. Os que falharam vão
 * para o fim, do mais antigo ao mais recente: destino fora do ar não consome o
 * tempo da execução antes de quem ainda não foi tentado.
 */
export async function filterPendingNotifications<T>(
  supabase: SupabaseClient<Database>,
  eventType: NotificationEvent,
  candidates: T[],
  subjectIdOf: (candidate: T) => string,
): Promise<T[]> {
  if (candidates.length === 0) return [];

  const since = new Date(Date.now() - DEFAULT_WINDOW_MS).toISOString();
  const recent = () =>
    supabase
      .from("notifications_log")
      .select("subject_id, sent_at")
      .eq("event_type", eventType)
      .in("subject_id", candidates.map(subjectIdOf))
      .gt("sent_at", since);

  const [sent, failed] = await Promise.all([
    recent().gte("response_status", 200).lt("response_status", 300),
    recent()
      .or("response_status.lt.200,response_status.gte.300")
      .order("sent_at", { ascending: false }),
  ]);
  const error = sent.error ?? failed.error;
  if (error) throw new Error(`detector.${eventType}.dedup: ${error.message}`);

  const delivered = new Set((sent.data ?? []).map((r) => r.subject_id));
  const lastFailure = new Map<string, number>();
  for (const r of failed.data ?? []) {
    if (!lastFailure.has(r.subject_id)) {
      lastFailure.set(r.subject_id, new Date(r.sent_at).getTime());
    }
  }
  const failedAt = (c: T) => lastFailure.get(subjectIdOf(c)) ?? 0;

  return candidates
    .filter((c) => !delivered.has(subjectIdOf(c)))
    .sort((a, b) => failedAt(a) - failedAt(b));
}
