import type { ResolvedSigners } from "@/lib/integrations/zapsign/signer-resolution";

function normEmail(e: string | undefined | null): string {
  return (e ?? "").trim().toLowerCase();
}

function normName(n: string | undefined | null): string {
  return (n ?? "").trim().toLowerCase();
}

export function matchSignerRole(
  apiSigner: { name?: string; email?: string },
  resolved: ResolvedSigners,
): "client" | "dryos" {
  const email = normEmail(apiSigner.email);
  if (email) {
    if (email === normEmail(resolved.clientEmail)) return "client";
    if (email === normEmail(resolved.dryosEmail)) return "dryos";
  }
  const name = normName(apiSigner.name);
  if (name) {
    if (name === normName(resolved.clientName)) return "client";
    if (name === normName(resolved.dryosName)) return "dryos";
  }
  return "client";
}