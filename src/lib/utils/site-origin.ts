/** Origem pública do app (links absolutos em convites). */

function normalizeOriginUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/$/, "");
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

/**
 * Resolve origem para links de convite.
 * Ordem: NEXT_PUBLIC_SITE_URL → NEXT_PUBLIC_APP_URL → requestHost → localhost.
 */
export function resolveSiteOrigin(requestHost?: string | null): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) return normalizeOriginUrl(explicit);

  const app = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (app) return normalizeOriginUrl(app);

  const host = requestHost?.trim();
  if (host) {
    const hostname = host.split(",")[0]?.trim() ?? host;
    const scheme = hostname.startsWith("localhost") ? "http" : "https";
    return `${scheme}://${hostname.replace(/\/$/, "")}`;
  }

  return "http://localhost:3000";
}

/** Fallback sem request (ex.: MCP, cron). */
export function getSiteOriginFromEnv(): string {
  return resolveSiteOrigin(null);
}
