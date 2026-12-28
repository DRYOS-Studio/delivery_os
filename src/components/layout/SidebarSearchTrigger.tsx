"use client";

import { Search } from "lucide-react";
import { useCommandPalette } from "@/components/command/CommandPalette";

export function SidebarSearchTrigger(): React.JSX.Element {
  const { openPalette, isMac } = useCommandPalette();
  return (
    <button
      type="button"
      onClick={openPalette}
      className="mb-5 w-full flex items-center gap-2 px-3 py-2 rounded-sm text-sm text-mute hover:bg-surface hover:text-ink transition-colors text-left"
    >
      <Search className="w-4 h-4 shrink-0" strokeWidth={1.75} />
      <span className="flex-1">Buscar…</span>
      <span className="font-mono text-[10px] text-mute-soft">
        {isMac ? "⌘K" : "Ctrl+K"}
      </span>
    </button>
  );
}