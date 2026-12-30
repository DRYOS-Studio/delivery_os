import { notFound } from "next/navigation";
import { DryosBrandMark } from "@/components/brand/DryosBrandMark";
import { FinancialPrivacyToggle } from "@/components/financial-privacy/FinancialPrivacyToggle";
import { FinancialPrivacyProvider } from "@/components/financial-privacy/FinancialPrivacyProvider";

/** Fixture estática para captura do header da sidebar (só desenvolvimento). */
export default function SidebarBrandScreenshotPage(): React.JSX.Element {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main className="p-8 bg-bg min-h-screen space-y-10">
      <section data-testid="sidebar-brand-visible">
        <p className="font-mono text-xs text-mute mb-3">Valores visíveis (initialHidden=false)</p>
        <FinancialPrivacyProvider initialHidden={false}>
          <div className="w-[220px] border border-line bg-surface p-5 rounded-sm">
            <SidebarBrandHeader />
          </div>
        </FinancialPrivacyProvider>
      </section>
      <section>
        <p className="font-mono text-xs text-mute mb-3">Valores ocultos (initialHidden=true)</p>
        <FinancialPrivacyProvider initialHidden>
          <div className="w-[220px] border border-line bg-surface p-5 rounded-sm">
            <SidebarBrandHeader />
          </div>
        </FinancialPrivacyProvider>
      </section>
      <section>
        <p className="font-mono text-xs text-mute mb-3">Favicon (icon.svg)</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" width={32} height={32} className="rounded-sm" />
      </section>
    </main>
  );
}

function SidebarBrandHeader(): React.JSX.Element {
  return (
    <div className="flex items-center gap-2">
      <DryosBrandMark />
      <div className="flex flex-col leading-tight min-w-0">
        <span className="font-display text-base text-ink font-semibold">DRYOS</span>
        <span className="font-mono text-[10px] text-mute uppercase tracking-wide">
          Studio
        </span>
      </div>
      <div className="ml-auto shrink-0">
        <FinancialPrivacyToggle />
      </div>
    </div>
  );
}