import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";

type ClientJourneyStatus = Database["public"]["Enums"]["client_journey_status"];

export async function finalizeClientIntakeAfterTemplate(
  supabase: SupabaseClient<Database>,
  clientId: string,
  baseDate: string,
): Promise<{ error: string | null }> {
  const { data: clientRow, error: clErr } = await supabase
    .from("clients")
    .select("journey_status")
    .eq("id", clientId)
    .maybeSingle();
  if (clErr) return { error: clErr.message };

  const journey = clientRow?.journey_status;
  const nextJourney: ClientJourneyStatus | undefined =
    journey === "onboarding_pendente" || journey === "onboarding_agendado"
      ? "em_implantacao"
      : undefined;

  const { error: updErr } = await supabase
    .from("clients")
    .update({
      onboarding_d0: baseDate,
      intake_hold_reason: null,
      intake_held_at: null,
      ...(nextJourney ? { journey_status: nextJourney } : {}),
    })
    .eq("id", clientId);

  if (updErr) return { error: updErr.message };
  return { error: null };
}