"use client";

import { MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils/cn";

type Props = {
  href: string | null | undefined;
  previewMode?: boolean;
  className?: string;
};

export function PartnerReferralWhatsAppButton({
  href,
  previewMode = false,
  className,
}: Props): React.JSX.Element | null {
  if (!href && !previewMode) return null;

  if (previewMode) {
    return (
      <button
        type="button"
        disabled
        title="Indisponível na prévia"
        className={cn(
          "w-full min-h-11 rounded-lg border border-line bg-surface text-sm text-mute px-4 py-3 inline-flex items-center justify-center gap-2 cursor-not-allowed",
          className,
        )}
      >
        <MessageCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
        Indicar pelo WhatsApp (prévia)
      </button>
    );
  }

  if (!href) return null;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "w-full min-h-11 rounded-lg border border-line bg-surface text-sm text-ink font-medium px-4 py-3 inline-flex items-center justify-center gap-2 hover:bg-card transition-colors",
        className,
      )}
    >
      <MessageCircle className="w-4 h-4 text-sage-deep shrink-0" strokeWidth={1.75} />
      Indicar pelo WhatsApp
    </a>
  );
}