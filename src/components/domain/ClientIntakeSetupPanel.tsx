"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ApplyTaskTemplateDialog } from "@/components/domain/ApplyTaskTemplateDialog";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { holdClientIntakeScheduleAction } from "@/lib/actions/client-intake";
import { createFrenteAction } from "@/lib/actions/frentes";
import { createOperationAction } from "@/lib/actions/operations";
import {
  CATALOG_GROUP_LABELS,
  CATALOG_OFFER_GROUPS,
  type CatalogOfferGroup,
} from "@/lib/catalog/catalog-offer";
import type { ApplyTemplateOperationPick } from "@/components/domain/ApplyTaskTemplateDialog";
import {
  calendarDateInTimeZone,
  TASKS_TIME_ZONE,
} from "@/lib/tasks/due-badge";

type Props = {
  clientId: string;
  clientName: string;
  onboardingD0: string | null;
  operationId: string | null;
  frenteId: string | null;
  catalogGroup: CatalogOfferGroup | null;
  templates: { id: string; name: string }[];
  defaultTemplateId: string | null;
  operations: ApplyTemplateOperationPick[];
  defaultAssigneeId: string | null;
};

export function ClientIntakeSetupPanel({
  clientId,
  clientName,
  onboardingD0,
  operationId: initialOperationId,
  frenteId: initialFrenteId,
  catalogGroup: initialCatalogGroup,
  templates,
  defaultTemplateId,
  operations,
  defaultAssigneeId,
}: Props): React.JSX.Element {
  const router = useRouter();
  const [operationId, setOperationId] = useState(initialOperationId);
  const [frenteId, setFrenteId] = useState(initialFrenteId);
  const [catalogGroup, setCatalogGroup] = useState<CatalogOfferGroup>(
    initialCatalogGroup ?? "dryos_os",
  );
  const [frenteName, setFrenteName] = useState(clientName);
  const [cycleType, setCycleType] = useState<"a" | "b" | "c" | "d" | "e">("a");
  const [domain, setDomain] = useState<"infra" | "dados_analiticos" | "dados_tecnicos">(
    "infra",
  );
  const [templateId, setTemplateId] = useState(
    defaultTemplateId ?? templates[0]?.id ?? "",
  );
  const [d0, setD0] = useState(
    onboardingD0 ?? calendarDateInTimeZone(new Date(), TASKS_TIME_ZONE),
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [applyOpen, setApplyOpen] = useState(false);

  const suggestedOpName = useMemo(() => {
    return `${clientName} ${CATALOG_GROUP_LABELS[catalogGroup]}`;
  }, [clientName, catalogGroup]);

  const readyForTemplate = Boolean(operationId && frenteId);

  async function createOperation(): Promise<void> {
    setBusy(true);
    setError(null);
    const fd = new FormData();
    fd.set("client_id", clientId);
    fd.set("catalog_group", catalogGroup);
    fd.set("name", suggestedOpName);
    fd.set("status", "em_construcao");
    const result = await createOperationAction(fd);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setOperationId(result.data.id);
    router.refresh();
  }

  async function createFrente(): Promise<void> {
    if (!operationId) return;
    setBusy(true);
    setError(null);
    const today = calendarDateInTimeZone(new Date(), TASKS_TIME_ZONE);
    const fd = new FormData();
    fd.set("name", frenteName.trim());
    fd.set("cycle_type", cycleType);
    fd.set("domain", domain);
    fd.set("phase", "descoberta");
    fd.set(
      "actionable_status",
      `aguardando aplicação do modelo de entrada desde ${today.split("-").reverse().join("/")}`,
    );
    const result = await createFrenteAction(operationId, fd);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setFrenteId(result.data.id);
    router.refresh();
  }

  async function holdSchedule(): Promise<void> {
    const reason = window.prompt("Motivo para deixar aguardando cronograma ou D0:");
    if (!reason?.trim()) return;
    setBusy(true);
    const result = await holdClientIntakeScheduleAction(clientId, reason.trim());
    setBusy(false);
    if (!result.ok) setError(result.error);
    else router.refresh();
  }

  return (
    <div className="space-y-4">
      <Card className="p-5 space-y-4">
        <h2 className="font-display text-lg text-ink font-semibold">
          Entrada de {clientName}
        </h2>
        <p className="text-sm text-mute">
          Configure a Operação, a Frente e aplique o modelo de tarefas com D0 em dia útil
          (fuso de São Paulo).
        </p>
        {error && <p className="text-sm text-critical">{error}</p>}

        {!operationId && (
          <section className="space-y-3 border-t border-line pt-4">
            <h3 className="text-sm font-medium text-ink">1. Operação</h3>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-mono text-[10px] uppercase text-mute">Linha comercial</span>
              <select
                className={fieldCn}
                value={catalogGroup}
                onChange={(e) => setCatalogGroup(e.target.value as CatalogOfferGroup)}
              >
                {CATALOG_OFFER_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {CATALOG_GROUP_LABELS[g]}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-sm text-mute">Nome sugerido: {suggestedOpName}</p>
            <Button type="button" variant="primary" disabled={busy} onClick={() => void createOperation()}>
              Criar operação
            </Button>
          </section>
        )}

        {operationId && !frenteId && (
          <section className="space-y-3 border-t border-line pt-4">
            <h3 className="text-sm font-medium text-ink">2. Frente</h3>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-mono text-[10px] uppercase text-mute">Nome</span>
              <input className={fieldCn} value={frenteName} onChange={(e) => setFrenteName(e.target.value)} />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-mono text-[10px] uppercase text-mute">Ciclo</span>
                <select
                  className={fieldCn}
                  value={cycleType}
                  onChange={(e) => setCycleType(e.target.value as typeof cycleType)}
                >
                  <option value="a">A — Finito</option>
                  <option value="b">B — Finito → recorrente</option>
                  <option value="c">C — Contínuo</option>
                  <option value="d">D — Episódico</option>
                  <option value="e">E — Manutenção</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-mono text-[10px] uppercase text-mute">Domínio</span>
                <select
                  className={fieldCn}
                  value={domain}
                  onChange={(e) => setDomain(e.target.value as typeof domain)}
                >
                  <option value="infra">Infra</option>
                  <option value="dados_analiticos">Dados analíticos</option>
                  <option value="dados_tecnicos">Dados técnicos</option>
                </select>
              </label>
            </div>
            <Button type="button" variant="primary" disabled={busy} onClick={() => void createFrente()}>
              Criar frente
            </Button>
          </section>
        )}

        {readyForTemplate && (
          <section className="space-y-3 border-t border-line pt-4">
            <h3 className="text-sm font-medium text-ink">3. Modelo e D0</h3>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-mono text-[10px] uppercase text-mute">Modelo de entrada</span>
              <select
                className={fieldCn}
                value={templateId}
                onChange={(e) => setTemplateId(e.target.value)}
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-mono text-[10px] uppercase text-mute">D0</span>
              <input
                type="date"
                className={fieldCn}
                value={d0}
                onChange={(e) => setD0(e.target.value)}
              />
            </label>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button type="button" variant="sage" disabled={busy} onClick={() => setApplyOpen(true)}>
                Aplicar modelo agora
              </Button>
              <Button type="button" variant="ghost" disabled={busy} onClick={() => void holdSchedule()}>
                Deixar aguardando cronograma
              </Button>
            </div>
          </section>
        )}
      </Card>

      {applyOpen && operationId && frenteId && (
        <ApplyTaskTemplateDialog
          templates={templates}
          operations={operations}
          initialTemplateId={templateId}
          initialOperationId={operationId}
          initialFrenteId={frenteId}
          initialBaseDate={d0}
          {...(defaultAssigneeId ? { initialAssigneeId: defaultAssigneeId } : {})}
          openOnMount
          finalizeIntake
          hideTrigger
          onClosed={() => setApplyOpen(false)}
        />
      )}
    </div>
  );
}

const fieldCn =
  "w-full bg-card border border-line rounded px-3 py-2 text-sm text-ink-soft focus:outline-none focus:border-line-strong";