import type { PublicTabPresence } from "@/lib/db/queries/public-tab-presence";
import type { TabDef } from "@/components/ui/TabsNav";

export type PublicTabKey = "visao" | "frentes" | "eventos" | "anexos" | "sla";

const TAB_LABELS: Record<PublicTabKey, string> = {
  visao: "Resumo",
  frentes: "Andamento",
  eventos: "Reuniões e decisões",
  anexos: "Arquivos",
  sla: "Atendimento",
};

export function buildVisiblePublicTabs(
  presence: PublicTabPresence,
): ReadonlyArray<TabDef<PublicTabKey>> {
  const tabs: TabDef<PublicTabKey>[] = [
    { key: "visao", label: TAB_LABELS.visao },
  ];
  if (presence.frentes) {
    tabs.push({ key: "frentes", label: TAB_LABELS.frentes });
  }
  if (presence.eventos) {
    tabs.push({ key: "eventos", label: TAB_LABELS.eventos });
  }
  if (presence.anexos) {
    tabs.push({ key: "anexos", label: TAB_LABELS.anexos });
  }
  if (presence.sla) {
    tabs.push({ key: "sla", label: TAB_LABELS.sla });
  }
  return tabs;
}

export function resolvePublicTab(
  tabRaw: string | undefined,
  presence: PublicTabPresence,
): PublicTabKey {
  const visible = buildVisiblePublicTabs(presence);
  const allowed = new Set(visible.map((t) => t.key));
  if (tabRaw && allowed.has(tabRaw as PublicTabKey)) {
    return tabRaw as PublicTabKey;
  }
  return "visao";
}