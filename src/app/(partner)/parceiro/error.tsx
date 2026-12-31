"use client";

import { useEffect } from "react";
import { PartnerReferralWhatsAppButton } from "@/components/domain/PartnerReferralWhatsAppButton";
import { usePartnerPortalWhatsAppUrl } from "@/components/domain/PartnerPortalWhatsAppContext";

type Props = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function PartnerPortalError({
  error,
  reset,
}: Props): React.JSX.Element {
  const whatsappReferralUrl = usePartnerPortalWhatsAppUrl();
  useEffect(() => {
    console.error("partner portal load failed", error);
  }, [error]);

  return (
    <div className="space-y-5 py-6 text-center">
      <p className="text-sm text-ink font-medium">
        Não foi possível carregar suas comissões.
      </p>
      <button
        type="button"
        onClick={() => reset()}
        className="min-h-11 px-5 rounded-lg bg-ink text-cream text-sm font-medium hover:opacity-90 transition-opacity"
      >
        Tentar novamente
      </button>
      <PartnerReferralWhatsAppButton href={whatsappReferralUrl} />
    </div>
  );
}