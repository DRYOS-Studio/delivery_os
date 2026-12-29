"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { createTaskAction } from "@/lib/actions/tasks";
import type { TaskScopeFilterOptions } from "@/lib/db/queries/task-scope-filters";
import type { TaskListScope } from "@/lib/tasks/task-list-scope";
import {
  assigneeIdsAfterInlineSave,
  defaultInlineAssigneeIds,
  inlineCreateTitleError,
  mergeAssigneesAfterScopeChange,
} from "@/lib/tasks/task-inline-create";
import { assigneeOptionsForClient, type TaskAssigneeOption } from "@/lib/utils/task-assignees";

export type InlineCreateContext = {
  scope: TaskListScope;
  scopeOptions: TaskScopeFilterOptions;
  assigneeOptions: TaskAssigneeOption[];
  /** Query string atual (preservada no refresh). */
  currentQuery: string;
};

type Props = InlineCreateContext & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Pré-seleciona se for opção válida nas opções da operação. */
  defaultAssigneePersonId?: string | null;
};

const inputCn =
  "w-full bg-card border border-line rounded px-3 py-2 text-sm text-ink-soft placeholder:text-mute-soft focus:outline-none focus:border-line-strong disabled:opacity-50";

export function TaskListInlineCreate({
  open,
  onOpenChange,
  scope,
  scopeOptions,
  assigneeOptions: initialAssigneeOptions,
  currentQuery,
  defaultAssigneePersonId = null,
}: Props): React.JSX.Element | null {
  const router = useRouter();
  const titleRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [titleError, setTitleError] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [operationId, setOperationId] = useState(scope.operationId ?? "");
  const [frenteId, setFrenteId] = useState(scope.frenteId ?? "");
  const [dueDate, setDueDate] = useState("");
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);

  const needsOperationPick = !scope.operationId && !scope.frenteId;
  const needsFrentePick = !scope.frenteId;

  const operations = useMemo(() => {
    if (scope.clientId) {
      return scopeOptions.operations.filter((o) => o.clientId === scope.clientId);
    }
    return scopeOptions.operations;
  }, [scope.clientId, scopeOptions.operations]);

  const frentes = useMemo(() => {
    const opId = scope.frenteId
      ? scopeOptions.frentes.find((f) => f.id === scope.frenteId)?.operationId
      : operationId || scope.operationId;
    if (!opId) return [];
    return scopeOptions.frentes.filter((f) => f.operationId === opId);
  }, [operationId, scope.frenteId, scope.operationId, scopeOptions.frentes]);

  const clientId = useMemo(() => {
    if (scope.clientId) return scope.clientId;
    const op =
      scopeOptions.operations.find((o) => o.id === (operationId || scope.operationId)) ??
      null;
    return op?.clientId ?? null;
  }, [operationId, scope.clientId, scope.operationId, scopeOptions.operations]);

  const assigneeOptions = useMemo(
    () => assigneeOptionsForClient(initialAssigneeOptions, clientId),
    [initialAssigneeOptions, clientId],
  );

  const assigneeOptionIds = useMemo(
    () => assigneeOptions.map((o) => o.id),
    [assigneeOptions],
  );

  const prevOpenRef = useRef(false);

  useEffect(() => {
    if (open && !prevOpenRef.current) {
      setTitle("");
      setTitleError(null);
      setGeneralError(null);
      setDueDate("");
      setOperationId(scope.operationId ?? "");
      setFrenteId(scope.frenteId ?? "");
      setAssigneeIds(
        defaultInlineAssigneeIds(assigneeOptionIds, defaultAssigneePersonId),
      );
    }
    prevOpenRef.current = open;
    if (open) {
      const t = window.setTimeout(() => titleRef.current?.focus(), 0);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [
    open,
    scope.frenteId,
    scope.operationId,
    assigneeOptionIds,
    defaultAssigneePersonId,
  ]);

  useEffect(() => {
    if (!open) return;
    setAssigneeIds((prev) =>
      mergeAssigneesAfterScopeChange(
        prev,
        assigneeOptionIds,
        defaultAssigneePersonId,
      ),
    );
  }, [assigneeOptionIds, defaultAssigneePersonId, open]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && open) {
        e.preventDefault();
        onOpenChange(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  const resolvedFrenteId = scope.frenteId ?? frenteId;

  async function submit() {
    setGeneralError(null);
    const titleErr = inlineCreateTitleError(title);
    if (titleErr) {
      setTitleError(titleErr);
      titleRef.current?.focus();
      return;
    }
    const trimmed = title.trim();
    if (!resolvedFrenteId) {
      setGeneralError("Selecione uma Frente.");
      return;
    }

    setIsSubmitting(true);
    const fd = new FormData();
    fd.set("title", trimmed);
    fd.set("description", "");
    fd.set("status", "todo");
    fd.set("start_date", "");
    fd.set("due_date", dueDate);
    fd.set("tags", "");
    fd.set("quick_win_id", "");
    fd.set("sla_incident_id", "");
    const allowed = new Set(assigneeOptions.map((o) => o.id));
    for (const id of assigneeIds.filter((v) => allowed.has(v))) {
      fd.append("assignee_person_ids", id);
    }

    const result = await createTaskAction(resolvedFrenteId, fd);
    setIsSubmitting(false);
    if (!result.ok) {
      if (result.code?.startsWith("validation_")) {
        if (result.code === "validation_title") setTitleError(result.error);
        else setGeneralError(result.error);
      } else {
        setGeneralError(result.error);
      }
      return;
    }
    const href = currentQuery ? `/tasks?${currentQuery}` : "/tasks";
    router.push(href);
    router.refresh();
    setTitle("");
    setTitleError(null);
    setDueDate("");
    setAssigneeIds(
      assigneeIdsAfterInlineSave(assigneeOptionIds, defaultAssigneePersonId),
    );
    titleRef.current?.focus();
  }

  function onTitleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      void submit();
    }
  }

  if (!open) return null;

  return (
    <li className="border-b border-line bg-surface/30 px-4 py-3 space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex-1 min-w-[12rem]">
          <label htmlFor="inline-task-title" className="sr-only">
            Título
          </label>
          <input
            ref={titleRef}
            id="inline-task-title"
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setTitleError(null);
            }}
            onKeyDown={onTitleKeyDown}
            disabled={isSubmitting}
            placeholder="Título da tarefa"
            className={inputCn}
            aria-invalid={titleError != null}
            aria-describedby={titleError ? "inline-task-title-error" : undefined}
          />
          {titleError && (
            <p id="inline-task-title-error" className="text-critical text-xs mt-1" role="alert">
              {titleError}
            </p>
          )}
        </div>
        {needsOperationPick && (
          <select
            aria-label="Operação"
            value={operationId}
            onChange={(e) => {
              setOperationId(e.target.value);
              setFrenteId("");
            }}
            disabled={isSubmitting}
            className={`${inputCn} max-w-[14rem]`}
          >
            <option value="">Operação…</option>
            {operations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        )}
        {needsFrentePick && (
          <select
            aria-label="Frente"
            value={frenteId}
            onChange={(e) => setFrenteId(e.target.value)}
            disabled={isSubmitting || (needsOperationPick && !operationId)}
            className={`${inputCn} max-w-[14rem]`}
          >
            <option value="">Frente…</option>
            {frentes.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        )}
        {scope.frenteId && (
          <span className="font-mono text-[10px] text-mute-soft py-2">
            {scopeOptions.frentes.find((f) => f.id === scope.frenteId)?.name ??
              "Frente do filtro"}
          </span>
        )}
        <input
          aria-label="Prazo"
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          disabled={isSubmitting}
          className={`${inputCn} max-w-[9rem]`}
        />
        <div className="min-w-[10rem] max-w-[14rem]">
          <MultiSelect
            id="inline-assignees"
            options={assigneeOptions}
            value={assigneeIds}
            onChange={setAssigneeIds}
            disabled={isSubmitting}
            placeholder="Responsável"
            emptyText="Nenhuma pessoa."
          />
        </div>
        <Button
          type="button"
          variant="primary"
          size="sm"
          disabled={isSubmitting}
          onClick={() => void submit()}
        >
          {isSubmitting ? "Salvando…" : "Salvar"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isSubmitting}
          onClick={() => onOpenChange(false)}
        >
          Fechar
        </Button>
      </div>
      {generalError && (
        <p className="text-critical text-xs" role="alert">
          {generalError}
        </p>
      )}
      <p className="font-mono text-[10px] text-mute-soft">
        Enter salva e abre outra · Esc fecha ·{" "}
        <Link href="/tasks/new" className="underline hover:text-ink">
          Mais opções
        </Link>
      </p>
    </li>
  );
}