"use client";

import { createContext, useContext } from "react";

const PartnerPortalWhatsAppContext = createContext<string | null>(null);

export function PartnerPortalWhatsAppProvider({
  whatsappReferralUrl,
  children,
}: {
  whatsappReferralUrl: string | null;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <PartnerPortalWhatsAppContext.Provider value={whatsappReferralUrl}>
      {children}
    </PartnerPortalWhatsAppContext.Provider>
  );
}

export function usePartnerPortalWhatsAppUrl(): string | null {
  return useContext(PartnerPortalWhatsAppContext);
}