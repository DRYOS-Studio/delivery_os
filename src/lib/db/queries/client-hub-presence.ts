import type { SupabaseClient } from "@supabase/supabase-js";
import { createServer } from "@/lib/db/client";
import type { Database } from "@/lib/db/types";
import type { HubPresenceResult } from "@/lib/utils/hub-more-menu";

async function headCount(
  query: PromiseLike<{ count: number | null; error: { message: string } | null }>,
): Promise<HubPresenceResult> {
  try {
    const { count, error } = await query;
    if (error) return { ok: false };
    return { ok: true, hasRecords: (count ?? 0) > 0 };
  } catch {
    return { ok: false };
  }
}

export type ClientHubPresence = {
  credentials: HubPresenceResult;
  externalPersons: HubPresenceResult;
  tooling: HubPresenceResult;
  cac: HubPresenceResult;
  diagnostic: HubPresenceResult;
};

export async function fetchClientHubPresence(
  clientId: string,
  options: { includeCac: boolean },
  supabase?: SupabaseClient<Database>,
): Promise<ClientHubPresence> {
  const db = supabase ?? (await createServer());

  const credentialsP = headCount(
    db
      .from("client_credentials")
      .select("id", { count: "exact", head: true })
      .eq("client_id", clientId)
      .is("archived_at", null),
  );

  const externalPersonsP = headCount(
    db
      .from("persons")
      .select("id", { count: "exact", head: true })
      .eq("client_id", clientId)
      .eq("kind", "external")
      .is("archived_at", null),
  );

  const repoP = headCount(
    db
      .from("repository_links")
      .select("id", { count: "exact", head: true })
      .eq("client_id", clientId),
  );

  const techP = headCount(
    db
      .from("client_tech_items")
      .select("id", { count: "exact", head: true })
      .eq("client_id", clientId),
  );

  const softwareP = headCount(
    db
      .from("client_software_items")
      .select("id", { count: "exact", head: true })
      .eq("client_id", clientId),
  );

  const diagnosticP = headCount(
    db
      .from("diagnostics")
      .select("id", { count: "exact", head: true })
      .eq("client_id", clientId),
  );

  const cacP = options.includeCac
    ? headCount(
        db
          .from("client_acquisition_costs")
          .select("id", { count: "exact", head: true })
          .eq("client_id", clientId),
      )
    : Promise.resolve({ ok: true as const, hasRecords: false });

  const [credentials, externalPersons, repo, tech, software, diagnostic, cac] =
    await Promise.all([
      credentialsP,
      externalPersonsP,
      repoP,
      techP,
      softwareP,
      diagnosticP,
      cacP,
    ]);

  const tooling: HubPresenceResult =
    !repo.ok || !tech.ok || !software.ok
      ? { ok: false }
      : {
          ok: true,
          hasRecords: repo.hasRecords || tech.hasRecords || software.hasRecords,
        };

  return {
    credentials,
    externalPersons,
    tooling,
    cac,
    diagnostic,
  };
}