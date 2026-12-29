"use client";

import { Layers, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  calendarDateInTimeZone,
  TASKS_TIME_ZONE,
} from "@/lib/tasks/due-badge";
import { DEFAULT_ASSIGNEE_NAME } from "@/lib/client-intake/constants";
import { IntakeActionDialog } from "@/components/domain/IntakeActionDialog";
import { Button } from "@/components/ui/Button";
import {
  applyTaskTemplateAction,
  listAssigneesForOperationAction,
  previewApplyTaskTemplateAction,
} from "@/lib/actions/task-templates";
import type { ApplyPreviewRow } from "@/lib/task-templates/apply-template";

export type ApplyTemplateOperationPick = {
  id: string;
  name: string;
  clientName: string;
  frentes: { id: string; name: string }[];
};

type PreviewRow = ApplyPreviewRow & {
  dueDateEdit: string;
  titleEdit: string;
};

function todayIsoSaoPaulo(): string {
  return calendarDateInTimeZone(new Date(), TASKS_TIME_ZONE);
}

function pickDefaultAssignee(
  people: { id: string; name: string }[],
): string {
  const matches = people.filter(
    (p) => p.name.trim().toLowerCase() === DEFAULT_ASSIGNEE_NAME.toLowerCase(),
  );
  return matches.length === 1 ? matches[0]!.id : "";
}

export function ApplyTaskTemplateDialog({
  templates,
  operations,
  initialTemplateId,
  initialOperationId,
  initialFrenteId,
  initialAssignees = [],
  initialBaseDate,
  initialAssigneeId,
  openOnMount = false,
  finalizeIntake = false,
  warnExistingRootTasks = false,
  hideTrigger = false,
  onClosed,
}: {
  templates: { id: string; name: string }[];
  operations: ApplyTemplateOperationPick[];
  initialTemplateId?: string;
  initialOperationId?: string;
  initialFrenteId?: string;
  initialAssignees?: { id: string; name: string }[];
  initialBaseDate?: string;
  initialAssigneeId?: string;
  openOnMount?: boolean;
  finalizeIntake?: boolean;
  /** Só no fluxo de entrada: conta tarefas-mãe e pede confirmação antes de aplicar. */
  warnExistingRootTasks?: boolean;
  hideTrigger?: boolean;
  onClosed?: () => void;
}): React.JSX.Element {
  const router = useRouter();
  const [open, setOpen] = useState(openOnMount);
  const [templateId, setTemplateId] = useState(initialTemplateId ?? templates[0]?.id ?? "");
  const [operationId, setOperationId] = useState(initialOperationId ?? "");
  const [frenteId, setFrenteId] = useState(initialFrenteId ?? "");
  const [clientLabel, setClientLabel] = useState("");
  const [baseDate, setBaseDate] = useState(initialBaseDate ?? todayIsoSaoPaulo());
  const [assigneeId, setAssigneeId] = useState(initialAssigneeId ?? "");
  const [assignees, setAssignees] = useState(initialAssignees);
  const [preview, setPreview] = useState<PreviewRow[] | null>(null);
  const [existingRootTasks, setExistingRootTasks] = useState(0);
  const [duplicateConfirmOpen, setDuplicateConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const selectedOp = useMemo(
    () => operations.find((o) => o.id === operationId),
    [operations, operationId],
  );

  const frentes = selectedOp?.frentes ?? [];

  useEffect(() => {
    if (openOnMount) {
      setOpen(true);
      if (initialOperationId) setOperationId(initialOperationId);
      if (initialFrenteId) setFrenteId(initialFrenteId);
      if (initialBaseDate) setBaseDate(initialBaseDate);
      if (initialAssigneeId) setAssigneeId(initialAssigneeId);
      if (initialAssignees.length) setAssignees(initialAssignees);
    }
  }, [
    openOnMount,
    initialOperationId,
    initialFrenteId,
    initialBaseDate,
    initialAssigneeId,
    initialAssignees,
  ]);

  useEffect(() => {
    if (!assigneeId && assignees.length > 0) {
      const def = initialAssigneeId || pickDefaultAssignee(assignees);
      if (def) setAssigneeId(def);
    }
  }, [assignees, assigneeId, initialAssigneeId]);

  const openDialog = () => {
    setOpen(true);
    setError(null);
    setPreview(null);
    if (!operationId && initialOperationId) setOperationId(initialOperationId);
    if (!frenteId && initialFrenteId) setFrenteId(initialFrenteId);
    if (selectedOp && !clientLabel) setClientLabel(selectedOp.clientName);
    if (initialAssignees.length) setAssignees(initialAssignees);
  };

  const onOperationChange = useCallback(
    async (opId: string) => {
      setOperationId(opId);
      setFrenteId("");
      setPreview(null);
      const op = operations.find((o) => o.id === opId);
      if (op) setClientLabel(op.clientName);
      if (initialOperationId === opId && initialAssignees.length) {
        setAssignees(initialAssignees);
        return;
      }
      const res = await listAssigneesForOperationAction(opId);
      if (res.ok) setAssignees(res.data);
      else setAssignees([]);
    },
    [operations, initialOperationId, initialAssignees],
  );

  const loadPreview = async () => {
    setError(null);
    setBusy(true);
    const res = await previewApplyTaskTemplateAction({
      template_id: templateId,
      operation_id: operationId,
      frente_id: frenteId,
      client_label: clientLabel,
      base_date: baseDate,
      ...(warnExistingRootTasks ? { check_existing_root_tasks: true } : {}),
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setExistingRootTasks(res.data.existingRootTasks ?? 0);
    setPreview(
      res.data.preview.map((row) => ({
        ...row,
        titleEdit: row.title,
        dueDateEdit: row.dueDate ?? "",
      })),
    );
  };

  function requestConfirmApply(): void {
    if (!preview?.length) return;
    if (warnExistingRootTasks && existingRootTasks > 0) {
      setDuplicateConfirmOpen(true);
      return;
    }
    void confirmApply();
  }

  const confirmApply = async () => {
    if (!preview?.length) return;
    setBusy(true);
    setError(null);
    const res = await applyTaskTemplateAction({
      template_id: templateId,
      operation_id: operationId,
      frente_id: frenteId,
      client_label: clientLabel,
      base_date: baseDate,
      default_assignee_person_id: assigneeId || null,
      finalize_intake: finalizeIntake,
      items: preview.map((row) => ({
        item_id: row.itemId,
        title: row.titleEdit,
        description: row.description,
        due_date: row.dueDateEdit ? row.dueDateEdit : null,
        status: row.status,
      })),
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setOpen(false);
    onClosed?.();
    router.refresh();
    router.push(
      `/operations/${res.data.operationId}/frentes/${res.data.frenteId}`,
    );
  };

  const closeDialog = () => {
    setOpen(false);
    onClosed?.();
  };

  const canConfigure =
    Boolean(templateId) && Boolean(operationId) && Boolean(frenteId) && Boolean(baseDate);

  return (
    <>
      {!hideTrigger && (
        <Button type="button" variant="ghost" size="sm" onClick={openDialog}>
          <Layers className="w-3.5 h-3.5" strokeWidth={1.75} />
          Aplicar modelo
        </Button>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-ink/40"
            aria-label="Fechar"
            onClick={closeDialog}
          />
          <div
            className="relative bg-card border border-line rounded-lg shadow-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 flex flex-col gap-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="apply-template-title"
          >
            <div className="flex items-start gap-2">
              <h2
                id="apply-template-title"
                className="font-display text-lg text-ink font-semibold"
              >
                Aplicar modelo de tarefas
              </h2>
              <button
                type="button"
                className="ml-auto p-1 text-mute hover:text-ink"
                onClick={closeDialog}
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            {error && (
              <p className="text-sm text-critical bg-critical-bg border border-critical rounded px-3 py-2">
                {error}
              </p>
            )}

            {!preview ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-sm sm:col-span-2">
                  <span className="font-mono text-[10px] uppercase text-mute">Modelo</span>
                  <select
                    className={inputCn}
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
                  <span className="font-mono text-[10px] uppercase text-mute">Operação</span>
                  <select
                    className={inputCn}
                    value={operationId}
                    onChange={(e) => void onOperationChange(e.target.value)}
                  >
                    <option value="">— selecionar —</option>
                    {operations.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.clientName} · {o.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-sm">
                  <span className="font-mono text-[10px] uppercase text-mute">Frente</span>
                  <select
                    className={inputCn}
                    value={frenteId}
                    disabled={!operationId}
                    onChange={(e) => setFrenteId(e.target.value)}
                  >
                    <option value="">— selecionar —</option>
                    {frentes.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-sm sm:col-span-2">
                  <span className="font-mono text-[10px] uppercase text-mute">
                    Nome do cliente (placeholders)
                  </span>
                  <input
                    className={inputCn}
                    value={clientLabel}
                    onChange={(e) => setClientLabel(e.target.value)}
                    placeholder="Substitui [cliente] e {{cliente}}"
                  />
                </label>
                <label className="flex flex-col gap-1 text-sm">
                  <span className="font-mono text-[10px] uppercase text-mute">Data base (D0)</span>
                  <input
                    type="date"
                    className={inputCn}
                    value={baseDate}
                    onChange={(e) => setBaseDate(e.target.value)}
                  />
                </label>
                <label className="flex flex-col gap-1 text-sm">
                  <span className="font-mono text-[10px] uppercase text-mute">
                    Responsável padrão
                  </span>
                  <select
                    className={inputCn}
                    value={assigneeId}
                    onChange={(e) => setAssigneeId(e.target.value)}
                    disabled={!operationId}
                  >
                    <option value="">— nenhum —</option>
                    {assignees.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="sm:col-span-2 flex gap-2 pt-2">
                  <Button
                    type="button"
                    variant="primary"
                    disabled={!canConfigure || busy}
                    onClick={() => void loadPreview()}
                  >
                    {busy ? "Gerando…" : "Pré-visualizar"}
                  </Button>
                  <Button type="button" variant="ghost" onClick={closeDialog}>
                    Cancelar
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <p className="text-sm text-mute">
                  Revise títulos e prazos antes de criar {preview.length} tarefa(s) na Frente.
                </p>
                <ul className="border border-line rounded divide-y divide-line text-sm">
                  {preview.map((row) => (
                    <li
                      key={row.itemId}
                      className={`p-3 flex flex-col gap-2 ${row.isSubtask ? "pl-8 bg-surface/50" : ""}`}
                    >
                      <input
                        className={inputCn}
                        value={row.titleEdit}
                        onChange={(e) =>
                          setPreview((prev) =>
                            prev?.map((p) =>
                              p.itemId === row.itemId
                                ? { ...p, titleEdit: e.target.value }
                                : p,
                            ) ?? null,
                          )
                        }
                      />
                      <input
                        type="date"
                        className={inputCn}
                        value={row.dueDateEdit}
                        onChange={(e) =>
                          setPreview((prev) =>
                            prev?.map((p) =>
                              p.itemId === row.itemId
                                ? { ...p, dueDateEdit: e.target.value }
                                : p,
                            ) ?? null,
                          )
                        }
                      />
                    </li>
                  ))}
                </ul>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="primary"
                    disabled={busy}
                    onClick={() => requestConfirmApply()}
                  >
                    {busy ? "Criando…" : "Criar tarefas"}
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => setPreview(null)}>
                    Voltar
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <IntakeActionDialog
        mode="confirm"
        open={duplicateConfirmOpen}
        title="Aplicar modelo nesta Frente"
        description="Esta Frente já tem tarefas. Aplicar o modelo pode duplicar tarefas-mãe ou o cronograma. Confirme só se isso for intencional."
        confirmLabel="Aplicar mesmo assim"
        busy={busy}
        onClose={() => setDuplicateConfirmOpen(false)}
        onConfirm={() => {
          setDuplicateConfirmOpen(false);
          void confirmApply();
        }}
      />
    </>
  );
}

const inputCn =
  "w-full bg-card border border-line rounded px-3 py-2 text-sm text-ink-soft focus:outline-none focus:border-line-strong";