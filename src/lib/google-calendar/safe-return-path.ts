/** Evita open redirect: só caminhos relativos com um único `/` inicial. */
export function sanitizeOAuthReturnPath(
  returnTo: string | null | undefined,
  fallback = "/profile",
): string {
  const trimmed = (returnTo ?? "").trim();
  if (!trimmed.startsWith("/")) return fallback;
  if (trimmed.startsWith("//")) return fallback;
  if (trimmed.startsWith("/\\")) return fallback;
  return trimmed;
}