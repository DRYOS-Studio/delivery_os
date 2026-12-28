import { SidebarNav } from "@/components/layout/SidebarNav";
import { SidebarSearchTrigger } from "@/components/layout/SidebarSearchTrigger";

/** Fallback estático da sidebar — sem contadores e sem grupo Admin (role desconhecida). */
export function SidebarFallback(): React.JSX.Element {
  return (
    <aside className="h-full w-full bg-surface border-r border-line p-5 flex flex-col overflow-y-auto">
      <div className="flex items-center gap-2 mb-7">
        <div className="w-8 h-8 rounded-sm bg-ink text-bg flex items-center justify-center font-display font-semibold text-sm">
          D
        </div>
        <div className="flex flex-col leading-tight">
          <span className="font-display text-base text-ink font-semibold">
            DRYOS
          </span>
          <span className="font-mono text-[10px] text-mute uppercase tracking-wide">
            Studio
          </span>
        </div>
      </div>

      <SidebarSearchTrigger />

      <SidebarNav isAdmin={false} />

      <div className="flex-1" />

      <div className="border-t border-line pt-3 mt-3 h-16 animate-pulse bg-surface rounded-sm" />
    </aside>
  );
}