"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ApplyTaskTemplateDialog } from "@/components/domain/ApplyTaskTemplateDialog";
import { IntakeActionDialog } from "@/components/domain/IntakeActionDialog";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  clientContractStatusLabel,
  type ClientContractStatus,
} from "@/lib/client-intake/contract-gate";
import {
  holdClientIntakeScheduleAction,
  markClientContractAwaitingSignatureAction,
  markClientContractSignedAction,
  overrideClientContractGateAction,
} from "@/lib/actions/client-intake";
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
  calendarDaysBetween,
  TASKS_TIME_ZONE,
} from "@/lib/tasks/due-badge";
import { formatDateBR } from "@/lib/utils/date";
import { useFinancialValuesHidden } from "@/components/financial-privacy/FinancialPrivacyProvider";
import { displayFinancialCurrency } from "@/lib/financial-privacy/format-display";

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
  inContractGate: boolean;
  canCreateOperation: boolean;
  primaryContractId: string | null;
  primaryContractStatus: ClientContractStatus | null;
  contractStartDate: string | null;
  contractMonthlyValue: number | null;
  contractImplementationFee: number | null;
  contractFirstBillingDate: string | null;
};

type IntakeDialog =
  | "hold"
  | "release"
  | "sign"
  | null;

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
  inContractGate,
  canCreateOperation,
  primaryContractId,
  primaryContractStatus,
  contractStartDate,
  contractMonthlyValue,
  contractImplementationFee,
  contractFirstBillingDate,
}: Props): React.JSX.Element {
  const hidden = useFinancialValuesHidden();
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
  const todayYmd = calendarDateInTimeZone(new Date(), TASKS_TIME_ZONE);
  const [d0, setD0] = useState(onboardingD0 ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [applyOpen, setApplyOpen] = useState(false);
  const [dialog, setDialog] = useState<IntakeDialog>(null);
  const [signStartDate, setSignStartDate] = useState(contractStartDate ?? "");

  useEffect(() => {
    setD0(onboardingD0 ?? "");
  }, [onboardingD0]);

  useEffect(() => {
    setSignStartDate(contractStartDate ?? "");
  }, [contractStartDate]);

  const suggestedOpName = useMemo(() => {
    return `${clientName} ${CATALOG_GROUP_LABELS[catalogGroup]}`;
  }, [clientName, catalogGroup]);

  const readyForTemplate = Boolean(operationId && frenteId);
  const showContractStep = inContractGate && !operationId;
  const contractSigned = primaryContractStatus === "vigente";

  const d0Warning = useMemo(() => {
    if (!d0) return null;
    const today = todayYmd;
    if (d0 < today) return "O D0 já passou: tarefas do modelo podem nascer atrasadas.";
    const ahead = calendarDaysBetween(today, d0);
    if (ahead > 14) return "O D0 está a mais de 14 dias no futuro.";
    return null;
  }, [d0, todayYmd]);

  const returnToEntrada = `/clients/${clientId}/entrada`;

  async function createOperation(): Promise<void> {
    if (!canCreateOperation) return;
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

  async function holdSchedule(reason: string): Promise<void> {
    setBusy(true);
    setError(null);
    const result = await holdClientIntakeScheduleAction(clientId, reason);
    setBusy(false);
    if (!result.ok) setError(result.error);
    else {
      setDialog(null);
      router.refresh();
    }
  }

  async function releaseWithoutContract(reason: string): Promise<void> {
    setBusy(true);
    setError(null);
    const result = await overrideClientContractGateAction(clientId, reason);
    setBusy(false);
    if (!result.ok) setError(result.error);
    else {
      setDialog(null);
      router.refresh();
    }
  }

  async function markAwaitingSignature(): Promise<void> {
    if (!primaryContractId) return;
    setBusy(true);
    const result = await markClientContractAwaitingSignatureAction(primaryContractId);
    setBusy(false);
    if (!result.ok) setError(result.error);
    else router.refresh();
  }

  async function markSigned(start: string): Promise<void> {
    if (!primaryContractId) return;
    setBusy(true);
    setError(null);
    const result = await markClientContractSignedAction(primaryContractId, start);
    setBusy(false);
    if (!result.ok) setError(result.error);
    else {
      setDialog(null);
      router.refresh();
    }
  }

  const signSummaryLines = useMemo(() => {
    const lines: string[] = [];
    if (contractMonthlyValue != null) {
      lines.push(
        `Mensalidade: ${displayFinancialCurrency(contractMonthlyValue, hidden)}`,
      );
    }
    if (contractImplementationFee != null && contractImplementationFee > 0) {
      lines.push(
        `Implantação: ${displayFinancialCurrency(contractImplementationFee, hidden)}`,
      );
    }
    if (contractFirstBillingDate) {
      lines.push(`Primeira cobrança: ${formatDateBR(contractFirstBillingDate)}`);
    }
    lines.push(
      "Marcar como assinado torna o contrato vigente. Nenhuma cobrança é gerada automaticamente neste passo.",
    );
    return lines;
  }, [
    contractMonthlyValue,
    contractImplementationFee,
    contractFirstBillingDate,
    hidden,
  ]);

  const operationStepNumber = showContractStep ? 2 : 1;
  const frenteStepNumber = operationStepNumber + 1;
  const templateStepNumber = frenteStepNumber + 1;

  return (
    <div className="space-y-4">
      <Card className="p-5 space-y-4">
        <h2 className="font-display text-lg text-ink font-semibold">
          Entrada de {clientName}
        </h2>
        <p className="text-sm text-mute">
          Registre o contrato, configure a Operação, a Frente e aplique o modelo com D0 em dia
          útil (fuso de São Paulo).
        </p>
        {error && <p className="text-sm text-critical">{error}</p>}

        {showContractStep && (
          <section className="space-y-3 border-t border-line pt-4">
            <h3 className="text-sm font-medium text-ink">1. Contrato</h3>
            {!primaryContractId && (
              <>
                <p className="text-sm text-mute">
                  Registre o contrato em rascunho antes da operação. O arquivo é opcional.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Link href={`/clients/${clientId}/contratos/new?returnTo=${encodeURIComponent(returnToEntrada)}`}>
                    <Button type="button" variant="primary" size="sm">
                      Registrar contrato
                    </Button>
                  </Link>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => setDialog("release")}
                  >
                    Liberar sem contrato
                  </Button>
                </div>
              </>
            )}
            {primaryContractId && !contractSigned && (
              <ContractMotionControls
                busy={busy}
                status={primaryContractStatus}
                onAwaiting={() => void markAwaitingSignature()}
                onSigned={() => setDialog("sign")}
                editHref={`/clients/${clientId}/contratos/${primaryContractId}/edit?returnTo=${encodeURIComponent(returnToEntrada)}`}
              />
            )}
            {primaryContractId && contractSigned && (
              <p className="text-sm text-mute">
                Contrato{" "}
                <span className="text-ink">
                  {primaryContractStatus ? clientContractStatusLabel(primaryContractStatus) : "vigente"}
                </span>
                {contractStartDate
                  ? ` · vigência a partir de ${contractStartDate.split("-").reverse().join("/")}`
                  : null}
                .{" "}
                <Link href={`/clients/${clientId}/cobrancas`} className="text-oak">
                  Gerar cobranças
                </Link>
              </p>
            )}
          </section>
        )}

        {!operationId && (
          <section className="space-y-3 border-t border-line pt-4">
            <h3 className="text-sm font-medium text-ink">
              {operationStepNumber}. Operação
            </h3>
            {!canCreateOperation && (
              <p className="text-sm text-mute">
                Disponível depois da assinatura do contrato.
              </p>
            )}
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-mono text-[10px] uppercase text-mute">Linha comercial</span>
              <select
                className={fieldCn}
                value={catalogGroup}
                disabled={!canCreateOperation}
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
            <Button
              type="button"
              variant="primary"
              disabled={busy || !canCreateOperation}
              onClick={() => void createOperation()}
            >
              Criar operação
            </Button>
          </section>
        )}

        {operationId && !frenteId && (
          <section className="space-y-3 border-t border-line pt-4">
            <h3 className="text-sm font-medium text-ink">{frenteStepNumber}. Frente</h3>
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
            <h3 className="text-sm font-medium text-ink">{templateStepNumber}. Modelo e D0</h3>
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
            {d0Warning && <p className="text-sm text-warning">{d0Warning}</p>}
            <div className="flex flex-wrap gap-2 pt-2">
              <Button type="button" variant="sage" disabled={busy || !d0} onClick={() => setApplyOpen(true)}>
                Aplicar modelo agora
              </Button>
              <Button type="button" variant="ghost" disabled={busy} onClick={() => setDialog("hold")}>
                Deixar aguardando cronograma
              </Button>
            </div>
          </section>
        )}
      </Card>

      <IntakeActionDialog
        mode="prompt"
        open={dialog === "hold"}
        title="Aguardar cronograma"
        description="O cliente fica pausado na entrada até definir D0 ou cronograma."
        promptLabel="Motivo"
        minLength={3}
        busy={busy}
        onClose={() => setDialog(null)}
        onConfirm={(reason) => void holdSchedule(reason)}
      />
      <IntakeActionDialog
        mode="prompt"
        open={dialog === "release"}
        title="Liberar sem contrato"
        description="A liberação manual é permanente e fica registrada com usuário e data."
        promptLabel="Motivo da liberação"
        minLength={10}
        busy={busy}
        onClose={() => setDialog(null)}
        onConfirm={(reason) => void releaseWithoutContract(reason)}
      />
      <IntakeActionDialog
        mode="confirm"
        open={dialog === "sign"}
        title="Confirmar assinatura"
        description={signSummaryLines.join("\n")}
        confirmLabel="Marcar como assinado"
        confirmDisabled={!signStartDate.trim()}
        busy={busy}
        onClose={() => setDialog(null)}
        onConfirm={() => void markSigned(signStartDate.trim())}
      >
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-mono text-[10px] uppercase text-mute">Início da vigência</span>
          <input
            type="date"
            className={fieldCn}
            value={signStartDate}
            onChange={(e) => setSignStartDate(e.target.value)}
            disabled={busy}
          />
        </label>
      </IntakeActionDialog>

      {applyOpen && operationId && frenteId && d0 && (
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
          warnExistingRootTasks
          hideTrigger
          onClosed={() => setApplyOpen(false)}
        />
      )}
    </div>
  );
}

function ContractMotionControls({
  busy,
  status,
  onAwaiting,
  onSigned,
  editHref,
}: {
  busy: boolean;
  status: ClientContractStatus | null;
  onAwaiting: () => void;
  onSigned: () => void;
  editHref: string;
}): React.JSX.Element {
  const canAwaiting = status === "rascunho" || status === "em_teste";
  const canSign =
    status === "rascunho" ||
    status === "aguardando_assinatura" ||
    status === "em_teste";

  return (
    <div className="space-y-2">
      <p className="text-sm text-mute">
        Status atual:{" "}
        <span className="text-ink">{status ? clientContractStatusLabel(status) : "—"}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <Link href={editHref}>
          <Button type="button" variant="ghost" size="sm">
            Editar contrato
          </Button>
        </Link>
        {canAwaiting && (
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onAwaiting}>
            Marcar como aguardando assinatura
          </Button>
        )}
        {canSign && (
          <Button type="button" variant="primary" size="sm" disabled={busy} onClick={onSigned}>
            Marcar como assinado
          </Button>
        )}
      </div>
    </div>
  );
}

const fieldCn =
  "w-full bg-card border border-line rounded px-3 py-2 text-sm text-ink-soft focus:outline-none focus:border-line-strong";