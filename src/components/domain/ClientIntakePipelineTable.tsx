"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ApplyTaskTemplateDialog } from "@/components/domain/ApplyTaskTemplateDialog";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import {
  holdClientIntakeScheduleAction,
  resumeClientIntakeScheduleAction,
} from "@/lib/actions/client-intake";
import {
  cancelRegistrationInvitationAction,
  copyRegistrationInvitationLinkAction,
  pauseRegistrationInvitationAction,
  regenerateRegistrationInvitationTokenAction,
  resumeRegistrationInvitationAction,
} from "@/lib/actions/client-registration";
import type { IntakePipelineRow } from "@/lib/client-intake/pipeline";
import { pipelineInviteStatusLabel } from "@/lib/client-intake/registration-invitation-status";
import type { ApplyTemplateOperationPick } from "@/components/domain/ApplyTaskTemplateDialog";

type Props = {
  rows: IntakePipelineRow[];
  templates: { id: string; name: string }[];
  operations: ApplyTemplateOperationPick[];
  defaultAssigneeId: string | null;
};

export function ClientIntakePipelineTable({
  rows,
  templates,
  operations,
  defaultAssigneeId,
}: Props): React.JSX.Element {
  const router = useRouter();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [applyRow, setApplyRow] = useState<IntakePipelineRow | null>(null);

  const { active, collapsed } = useMemo(() => {
    const a = rows.filter((r) => !r.collapsed);
    const c = rows.filter((r) => r.collapsed);
    return { active: a, collapsed: c };
  }, [rows]);

  async function runInvite(
    row: IntakePipelineRow,
    action: "copy" | "regenerate" | "cancel" | "pause" | "resume",
  ): Promise<void> {
    setBusyKey(row.rowKey);
    setMessage(null);
  const id = row.invitationId;
    if (action === "copy") {
      const result = await copyRegistrationInvitationLinkAction(id);
      if (result.ok) {
        await navigator.clipboard.writeText(result.data.registrationUrl);
        setMessage("Link copiado.");
      } else setMessage(result.error);
    } else if (action === "regenerate") {
      const result = await regenerateRegistrationInvitationTokenAction(id);
      if (result.ok) {
        await navigator.clipboard.writeText(result.data.registrationUrl);
        setMessage("Novo link gerado e copiado.");
        router.refresh();
      } else setMessage(result.error);
    } else if (action === "cancel") {
      if (!window.confirm("Cancelar este convite?")) {
        setBusyKey(null);
        return;
      }
      const result = await cancelRegistrationInvitationAction(id);
      if (!result.ok) setMessage(result.error);
      else router.refresh();
    } else if (action === "pause") {
      const reason = window.prompt("Motivo da pausa de negociação:");
      if (!reason?.trim()) {
        setBusyKey(null);
        return;
      }
      const result = await pauseRegistrationInvitationAction(id, reason.trim());
      if (!result.ok) setMessage(result.error);
      else router.refresh();
    } else if (action === "resume") {
      const result = await resumeRegistrationInvitationAction(id);
      if (!result.ok) setMessage(result.error);
      else router.refresh();
    }
    setBusyKey(null);
  }

  async function holdSchedule(row: IntakePipelineRow): Promise<void> {
    if (!row.clientId) return;
    const reason = window.prompt("Motivo para aguardar cronograma ou D0:");
    if (!reason?.trim()) return;
    setBusyKey(row.rowKey);
    const result = await holdClientIntakeScheduleAction(row.clientId, reason.trim());
    if (!result.ok) setMessage(result.error);
    else router.refresh();
    setBusyKey(null);
  }

  async function resumeSchedule(row: IntakePipelineRow): Promise<void> {
    if (!row.clientId) return;
    setBusyKey(row.rowKey);
    const result =
      row.stage === "pausa_negociacao"
        ? await resumeRegistrationInvitationAction(row.invitationId)
        : await resumeClientIntakeScheduleAction(row.clientId);
    if (!result.ok) setMessage(result.error);
    else router.refresh();
    setBusyKey(null);
  }

  function renderActions(row: IntakePipelineRow): React.JSX.Element {
    const busy = busyKey === row.rowKey;
    switch (row.stage) {
      case "convite_enviado":
        return (
          <ActionRow busy={busy}>
            <Button type="button" size="sm" variant="primary" disabled={busy} onClick={() => void runInvite(row, "copy")}>
              Copiar link
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void runInvite(row, "regenerate")}>
              Regerar
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void runInvite(row, "cancel")}>
              Cancelar
            </Button>
          </ActionRow>
        );
      case "cadastro_preenchido":
        return (
          <ActionRow busy={busy}>
            <Link href={`/clients/registration-invites/${row.invitationId}`}>
              <Button type="button" size="sm" variant="primary">
                Revisar e aprovar
              </Button>
            </Link>
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void runInvite(row, "pause")}>
              Colocar em pausa
            </Button>
          </ActionRow>
        );
      case "pausa_negociacao":
        return (
          <ActionRow busy={busy}>
            <Button type="button" size="sm" variant="primary" disabled={busy} onClick={() => void resumeSchedule(row)}>
              Retomar
            </Button>
            <Link href={`/clients/registration-invites/${row.invitationId}`}>
              <Button type="button" size="sm" variant="ghost">
                Revisar e aprovar
              </Button>
            </Link>
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void runInvite(row, "cancel")}>
              Cancelar
            </Button>
          </ActionRow>
        );
      case "contrato_pendente":
        return (
          <ActionRow busy={busy}>
            {row.clientId && (
              <Link href={`/clients/${row.clientId}/entrada`}>
                <Button type="button" size="sm" variant="primary">
                  Registrar contrato
                </Button>
              </Link>
            )}
            {row.clientId && (
              <Link href={`/clients/${row.clientId}`}>
                <Button type="button" size="sm" variant="ghost">
                  Abrir cliente
                </Button>
              </Link>
            )}
          </ActionRow>
        );
      case "aguardando_assinatura":
        return (
          <ActionRow busy={busy}>
            {row.clientId && (
              <Link href={`/clients/${row.clientId}/entrada`}>
                <Button type="button" size="sm" variant="primary">
                  Ver contrato
                </Button>
              </Link>
            )}
          </ActionRow>
        );
      case "aprovado_setup":
        return (
          <ActionRow busy={busy}>
            {row.clientId && (
              <Link href={`/clients/${row.clientId}/entrada`}>
                <Button type="button" size="sm" variant="primary">
                  Configurar operação
                </Button>
              </Link>
            )}
            {row.clientId && (
              <Link href={`/clients/${row.clientId}`}>
                <Button type="button" size="sm" variant="ghost">
                  Abrir cliente
                </Button>
              </Link>
            )}
          </ActionRow>
        );
      case "aguardando_cronograma":
        return (
          <ActionRow busy={busy}>
            <Button type="button" size="sm" variant="primary" disabled={busy} onClick={() => setApplyRow(row)}>
              Aplicar modelo de entrada
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void resumeSchedule(row)}>
              Retomar
            </Button>
            {row.operationId && (
              <Link href={`/operations/${row.operationId}`}>
                <Button type="button" size="sm" variant="ghost">
                  Abrir operação
                </Button>
              </Link>
            )}
          </ActionRow>
        );
      case "setup_pendente":
        return (
          <ActionRow busy={busy}>
            <Button type="button" size="sm" variant="primary" disabled={busy} onClick={() => setApplyRow(row)}>
              Aplicar modelo de entrada
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void holdSchedule(row)}>
              Colocar em aguardando cronograma
            </Button>
          </ActionRow>
        );
      case "em_implantacao":
        return (
          <ActionRow busy={busy}>
            {row.operationId && row.frenteId && (
              <Link href={`/operations/${row.operationId}/frentes/${row.frenteId}`}>
                <Button type="button" size="sm" variant="primary">
                  Abrir frente
                </Button>
              </Link>
            )}
            {row.operationId && row.frenteId && (
              <Link href={`/operations/${row.operationId}/frentes/${row.frenteId}?tab=tasks`}>
                <Button type="button" size="sm" variant="ghost">
                  Ver tarefas sem prazo
                </Button>
              </Link>
            )}
          </ActionRow>
        );
      default:
        return <span />;
    }
  }

  if (rows.length === 0) {
    return (
      <p className="text-sm text-mute py-8 text-center">
        Nenhum cliente na fila de entrada no momento.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {message && (
        <p className="text-sm text-mute font-mono text-[11px]">{message}</p>
      )}
      <PipelineSection title="Na fila" items={active} renderActions={renderActions} />
      {collapsed.length > 0 && (
        <details className="border border-line rounded bg-card">
          <summary className="px-4 py-3 text-sm text-mute cursor-pointer">
            Encerrados e expirados ({collapsed.length})
          </summary>
          <ul className="divide-y divide-line border-t border-line">
            {collapsed.map((row) => (
              <PipelineRow key={row.rowKey} row={row} renderActions={renderActions} />
            ))}
          </ul>
        </details>
      )}
      {applyRow && applyRow.operationId && applyRow.frenteId && (
        <ApplyTaskTemplateDialog
          templates={templates}
          operations={operations}
          {...(applyRow.templateId ?? templates[0]?.id
            ? { initialTemplateId: applyRow.templateId ?? templates[0]!.id }
            : {})}
          initialOperationId={applyRow.operationId}
          initialFrenteId={applyRow.frenteId}
          {...(applyRow.onboardingD0 ? { initialBaseDate: applyRow.onboardingD0 } : {})}
          {...(defaultAssigneeId ? { initialAssigneeId: defaultAssigneeId } : {})}
          openOnMount
          finalizeIntake
          warnExistingRootTasks
          hideTrigger
          onClosed={() => setApplyRow(null)}
        />
      )}
    </div>
  );
}

function PipelineSection({
  title,
  items,
  renderActions,
}: {
  title: string;
  items: IntakePipelineRow[];
  renderActions: (row: IntakePipelineRow) => React.JSX.Element;
}): React.JSX.Element {
  return (
    <section>
      <h2 className="font-mono text-[10px] uppercase text-mute mb-2">{title}</h2>
      <ul className="bg-card border border-line rounded shadow-sm divide-y divide-line">
        {items.map((row) => (
          <PipelineRow key={row.rowKey} row={row} renderActions={renderActions} />
        ))}
      </ul>
    </section>
  );
}

function PipelineRow({
  row,
  renderActions,
}: {
  row: IntakePipelineRow;
  renderActions: (row: IntakePipelineRow) => React.JSX.Element;
}): React.JSX.Element {
  const statusLabel = pipelineInviteStatusLabel(
    row.effectiveInviteStatus,
    row.stageLabel,
    row.collapsed,
  );
  const variant =
    row.effectiveInviteStatus === "expirado" || row.stage === "pausa_negociacao"
      ? "critical"
      : row.stage === "cadastro_preenchido"
        ? "warning"
        : row.stage === "em_implantacao"
          ? "ok"
          : "neutral";

  return (
    <li className="px-4 py-3 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-ink">{row.displayName}</span>
          <Pill variant={variant}>{statusLabel}</Pill>
        </div>
        <p className="font-mono text-[10px] text-mute mt-1">
          {row.daysInStage} dia(s) nesta etapa
        </p>
      </div>
      <div className="flex flex-wrap gap-2">{renderActions(row)}</div>
    </li>
  );
}

function ActionRow({
  children,
  busy,
}: {
  children: React.ReactNode;
  busy: boolean;
}): React.JSX.Element {
  return (
    <div className={`flex flex-wrap gap-2 ${busy ? "opacity-60 pointer-events-none" : ""}`}>
      {children}
    </div>
  );
}