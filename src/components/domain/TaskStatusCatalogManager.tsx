"use client";

import { Archive, ArchiveRestore, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import {
  createTaskStatusAction,
  setTaskStatusActiveAction,
  updateTaskStatusAction,
} from "@/lib/actions/task-statuses";
import {
  TASK_STATUS_SEMANTICS,
  type TaskStatusCatalogEntry,
  type TaskStatusSemantic,
} from "@/lib/tasks/task-status-catalog";
import type { PillVariant } from "@/components/ui/Pill";

const SEMANTIC_LABEL: Record<TaskStatusSemantic, string> = {
  open: "Aberta (início)",
  in_progress: "Em execução",
  waiting: "Aguardando / bloqueada",
  review: "Revisão",
  done: "Concluída",
};

const PILL_OPTIONS: PillVariant[] = [
  "neutral",
  "oak",
  "sage",
  "ok",
  "warning",
  "critical",
];

export function TaskStatusCatalogManager({
  statuses,
}: {
  statuses: TaskStatusCatalogEntry[];
}): React.JSX.Element {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const [newLabel, setNewLabel] = useState("");
  const [newSemantic, setNewSemantic] = useState<TaskStatusSemantic>("waiting");
  const [newPill, setNewPill] = useState<PillVariant>("warning");
  const [newOrder, setNewOrder] = useState(
    String((statuses.at(-1)?.sortOrder ?? 0) + 10),
  );

  function create() {
    const label = newLabel.trim();
    if (label.length < 2) {
      setError("Mínimo 2 caracteres.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const r = await createTaskStatusAction({
        label,
        semanticCategory: newSemantic,
        pillVariant: newPill,
        sortOrder: Number(newOrder) || 0,
      });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setNewLabel("");
      router.refresh();
    });
  }

  function saveRow(row: TaskStatusCatalogEntry, draft: Partial<TaskStatusCatalogEntry>) {
    startTransition(async () => {
      const r = await updateTaskStatusAction({
        key: row.key,
        label: draft.label,
        pillVariant: draft.pillVariant,
        sortOrder: draft.sortOrder,
        semanticCategory: draft.semanticCategory,
      });
      if (!r.ok) setError(r.error);
      else router.refresh();
    });
  }

  function toggleActive(key: string, active: boolean) {
    startTransition(async () => {
      const r = await setTaskStatusActiveAction(key, active);
      if (!r.ok) setError(r.error);
      else router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-mute font-body max-w-2xl">
        Status do sistema não podem ser desativados; renomeie, reordene e ajuste a cor.
        Tarefas existentes mantêm referência a status inativos.
      </p>

      <div className="flex flex-wrap items-end gap-2">
          <label className="flex-1 min-w-[160px] space-y-1">
            <span className="block font-mono text-[10px] text-mute uppercase tracking-wide">
              Nome do status
            </span>
            <input
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              disabled={isPending}
              placeholder='ex: Aguardando cliente'
              className="w-full bg-card border border-line rounded px-3 py-2 text-sm text-ink-soft placeholder:text-mute-soft focus:outline-none focus:border-line-strong disabled:opacity-50"
            />
          </label>
          <label className="space-y-1">
            <span className="block font-mono text-[10px] text-mute uppercase tracking-wide">
              Categoria
            </span>
            <select
              value={newSemantic}
              onChange={(e) => setNewSemantic(e.target.value as TaskStatusSemantic)}
              disabled={isPending}
              className="bg-card border border-line rounded px-3 py-2 text-sm"
            >
              {TASK_STATUS_SEMANTICS.map((s) => (
                <option key={s} value={s}>
                  {SEMANTIC_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="block font-mono text-[10px] text-mute uppercase tracking-wide">
              Cor
            </span>
            <select
              value={newPill}
              onChange={(e) => setNewPill(e.target.value as PillVariant)}
              disabled={isPending}
              className="bg-card border border-line rounded px-3 py-2 text-sm"
            >
              {PILL_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
          <label className="w-20 space-y-1">
            <span className="block font-mono text-[10px] text-mute uppercase tracking-wide">
              Ordem
            </span>
            <input
              type="number"
              value={newOrder}
              onChange={(e) => setNewOrder(e.target.value)}
              disabled={isPending}
              className="w-full bg-card border border-line rounded px-2 py-2 text-sm"
            />
          </label>
          <Button type="button" variant="sage" onClick={create} disabled={isPending}>
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            Criar status
          </Button>
        </div>

      {error ? (
        <p className="text-critical text-xs" role="alert">
          {error}
        </p>
      ) : null}

      <div className="bg-card border border-line rounded shadow-sm overflow-hidden">
        <ul className="divide-y divide-line">
          {statuses.map((row) => (
            <StatusRow
              key={row.key}
              row={row}
              disabled={isPending}
              onSave={saveRow}
              onToggleActive={toggleActive}
            />
          ))}
        </ul>
      </div>
    </div>
  );
}

function StatusRow({
  row,
  disabled,
  onSave,
  onToggleActive,
}: {
  row: TaskStatusCatalogEntry;
  disabled: boolean;
  onSave: (row: TaskStatusCatalogEntry, draft: Partial<TaskStatusCatalogEntry>) => void;
  onToggleActive: (key: string, active: boolean) => void;
}): React.JSX.Element {
  const [label, setLabel] = useState(row.label);
  const [pill, setPill] = useState(row.pillVariant);
  const [order, setOrder] = useState(String(row.sortOrder));
  const [semantic, setSemantic] = useState(row.semanticCategory);

  return (
    <li className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <Pill variant={row.pillVariant} showDot>
          {row.label}
        </Pill>
        <span className="font-mono text-[10px] text-mute">{row.key}</span>
        {row.isSystem ? (
          <span className="font-mono text-[10px] text-mute-soft uppercase">sistema</span>
        ) : null}
        {!row.isActive ? (
          <span className="font-mono text-[10px] text-warning uppercase">inativo</span>
        ) : null}
      </div>

      <div className="flex flex-wrap items-end gap-2 flex-1 md:justify-end">
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          disabled={disabled}
          className="min-w-[140px] flex-1 bg-card border border-line rounded px-2 py-1.5 text-sm"
        />
        <select
          value={semantic}
          onChange={(e) => setSemantic(e.target.value as TaskStatusSemantic)}
          disabled={disabled || row.isSystem}
          className="bg-card border border-line rounded px-2 py-1.5 text-xs"
          title="Categoria semântica"
        >
          {TASK_STATUS_SEMANTICS.map((s) => (
            <option key={s} value={s}>
              {SEMANTIC_LABEL[s]}
            </option>
          ))}
        </select>
        <select
          value={pill}
          onChange={(e) => setPill(e.target.value as PillVariant)}
          disabled={disabled}
          className="bg-card border border-line rounded px-2 py-1.5 text-xs"
        >
          {PILL_OPTIONS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <input
          type="number"
          value={order}
          onChange={(e) => setOrder(e.target.value)}
          disabled={disabled}
          className="w-16 bg-card border border-line rounded px-2 py-1.5 text-sm"
        />
        <Button
          type="button"
          variant="primary"
          disabled={disabled}
          onClick={() =>
            onSave(row, {
              label: label.trim(),
              pillVariant: pill,
              sortOrder: Number(order) || row.sortOrder,
              semanticCategory: semantic,
            })
          }
        >
          Salvar
        </Button>
        {!row.isSystem ? (
          <Button
            type="button"
            variant="ghost"
            disabled={disabled}
            onClick={() => onToggleActive(row.key, !row.isActive)}
            title={row.isActive ? "Desativar" : "Reativar"}
          >
            {row.isActive ? (
              <Archive className="w-4 h-4" strokeWidth={1.75} />
            ) : (
              <ArchiveRestore className="w-4 h-4" strokeWidth={1.75} />
            )}
          </Button>
        ) : null}
      </div>
    </li>
  );
}