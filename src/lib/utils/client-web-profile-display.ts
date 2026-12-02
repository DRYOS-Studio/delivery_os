import type { ClientWebProfileKind } from "@/lib/validators/client-web-profile";

export function clientWebProfileKindLabel(kind: ClientWebProfileKind): string {
  switch (kind) {
    case "website":
      return "Site";
    case "instagram":
      return "Instagram";
    case "tiktok":
      return "TikTok";
    case "google_business":
      return "Google Meu Negócio";
    default: {
      const _exhaustive: never = kind;
      return _exhaustive;
    }
  }
}

export function clientWebProfileHref(
  url: string,
  kind: ClientWebProfileKind,
): string {
  const trimmed = url.trim();
  if (trimmed.includes("://")) return trimmed;
  switch (kind) {
    case "website":
      return `https://${trimmed.replace(/^\/\//, "")}`;
    case "instagram":
      return trimmed.startsWith("@")
        ? `https://instagram.com/${trimmed.slice(1)}`
        : `https://instagram.com/${trimmed}`;
    case "tiktok":
      return trimmed.startsWith("@")
        ? `https://www.tiktok.com/${trimmed}`
        : `https://www.tiktok.com/@${trimmed.replace(/^@/, "")}`;
    case "google_business":
      return trimmed.startsWith("http") ? trimmed : `https://${trimmed}`;
    default: {
      const _exhaustive: never = kind;
      return _exhaustive;
    }
  }
}