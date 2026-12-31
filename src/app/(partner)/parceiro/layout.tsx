import { LogOut } from "lucide-react";
import { DryosBrandMark } from "@/components/brand/DryosBrandMark";
import { PartnerPortalWhatsAppProvider } from "@/components/domain/PartnerPortalWhatsAppContext";
import { FinancialPrivacyToggle } from "@/components/financial-privacy/FinancialPrivacyToggle";
import { signOutAction } from "@/lib/actions/auth";
import { requirePartner } from "@/lib/auth/server";
import { getPartnerReferralWhatsAppUrl } from "@/lib/config/partner-referral-whatsapp";

export default async function PartnerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await requirePartner();
  const email = profile.user.email ?? "";
  const whatsappReferralUrl = getPartnerReferralWhatsAppUrl();

  return (
    <PartnerPortalWhatsAppProvider whatsappReferralUrl={whatsappReferralUrl}>
    <div className="min-h-screen bg-bg">
      <header className="sticky top-0 z-10 bg-surface border-b border-line px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <DryosBrandMark size="sm" />
          <div className="min-w-0">
            <span className="font-display text-base text-ink font-semibold">
              DRYOS Studio
            </span>
            <p className="font-mono text-[10px] text-mute truncate max-w-[14rem]">
              {email}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <FinancialPrivacyToggle size="sm" />
          <form action={signOutAction}>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 text-sm text-mute hover:text-ink transition-colors"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.75} />
              Sair
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-lg px-4 py-6">{children}</main>
    </div>
    </PartnerPortalWhatsAppProvider>
  );
}