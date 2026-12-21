"use client";

import { GripVertical, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { replaceTaskTemplateItemsAction } from "@/lib/actions/task-templates";
import type { TaskTemplateItemRow } from "@/lib/db/queries/task-templates";

type EditorItem = {
  clientKey: string;
  parentClientKey: string | null;
  title: string;
  description: string;
  task_kind: "general" | "design";
  due_offset_days: string;
  sort_order: number;
  default_status: string;
};

function newKey(): string {
  return `k_${Math.random().toString(36).slice(2, 10)}`;
}

function fromRows(rows: TaskTemplateItemRow[]): EditorItem[] {
  const idToKey = new Map(rows.map((r) => [r.id, newKey()]));
  return rows.map((r, idx) => ({
    clientKey: idToKey.get(r.id) ?? newKey(),
    parentClientKey: r.parentItemId ? (idToKey.get(r.parentItemId) ?? null) : null,
    title: r.title,
    description: r.description ?? "",
    task_kind: r.taskKind,
    due_offset_days: r.dueOffsetDays != null ? String(r.dueOffsetDays) : "",
    sort_order: r.sortOrder ?? idx,
    default_status: r.defaultStatus ?? "todo",
  }));
}

export type TaskTemplateStatusOption = {
  key: string;
  label: string;
};

export function TaskTemplateItemsEditor({
  templateId,
  initialItems,
  statusOptions,
}: {
  templateId: string;
  initialItems: TaskTemplateItemRow[];
  statusOptions: TaskTemplateStatusOption[];
}): React.JSX.Element {
  const router = useRouter();
  const [items, setItems] = useState<EditorItem[]>(() => fromRows(initialItems));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const parents = useMemo(
    () => items.filter((i) => !i.parentClientKey),
    [items],
  );

  const addParent = useCallback(() => {
    setItems((prev) => [
      ...prev,
      {
        clientKey: newKey(),
        parentClientKey: null,
        title: "",
        description: "",
        task_kind: "general",
        due_offset_days: "",
        sort_order: prev.filter((p) => !p.parentClientKey).length,
        default_status: "todo",
      },
    ]);
  }, []);

  const addSubtask = useCallback((parentKey: string) => {
    setItems((prev) => [
      ...prev,
      {
        clientKey: newKey(),
        parentClientKey: parentKey,
        title: "",
        description: "",
        task_kind: "general",
        due_offset_days: "",
        sort_order: prev.filter((p) => p.parentClientKey === parentKey).length,
        default_status: "todo",
      },
    ]);
  }, []);

  const removeItem = useCallback((clientKey: string) => {
    setItems((prev) =>
      prev.filter((i) => i.clientKey !== clientKey && i.parentClientKey !== clientKey),
    );
  }, []);

  const updateItem = useCallback(
    (clientKey: string, patch: Partial<EditorItem>) => {
      setItems((prev) =>
        prev.map((i) => (i.clientKey === clientKey ? { ...i, ...patch } : i)),
      );
    },
    [],
  );

  const save = async () => {
    setError(null);
    setSaving(true);
    const payload = {
      items: items.map((item, index) => ({
        clientKey: item.clientKey,
        parentClientKey: item.parentClientKey,
        title: item.title.trim(),
        description: item.description.trim() || undefined,
        task_kind: item.task_kind,
        due_offset_days:
          item.due_offset_days === "" ? null : Number(item.due_offset_days),
        sort_order: item.parentClientKey ? item.sort_order : index,
        default_status:
          item.default_status === "" ? null : item.default_status,
      })),
    };
    const result = await replaceTaskTemplateItemsAction(templateId, payload);
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <h2 className="font-display text-lg text-ink font-semibold">Tarefas do modelo</h2>
        <Pill variant="neutral">{items.length}</Pill>
        <p className="text-xs text-mute ml-2">
          Use [cliente] ou {"{{cliente}}"} no título. Prazo relativo: D+N em dias.
        </p>
        <Button
          type="button"
          variant="sage"
          size="sm"
          className="ml-auto"
          onClick={addParent}
        >
          <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
          Tarefa
        </Button>
      </div>

      {error && (
        <p className="text-sm text-critical" role="alert">
          {error}
        </p>
      )}

      {parents.length === 0 ? (
        <div className="bg-card border border-line rounded p-6 text-sm text-mute text-center">
          Nenhuma tarefa no modelo. Adicione a primeira.
        </div>
      ) : (
        <ul className="flex flex-col gap-4">
          {parents.map((parent) => {
            const subs = items.filter((i) => i.parentClientKey === parent.clientKey);
            return (
              <li
                key={parent.clientKey}
                className="bg-card border border-line rounded p-4 flex flex-col gap-3"
              >
                <ItemFields
                  item={parent}
                  statusOptions={statusOptions}
                  onChange={(patch) => updateItem(parent.clientKey, patch)}
                  onRemove={() => removeItem(parent.clientKey)}
                />
                {subs.map((sub) => (
                  <h3
                    key={sub.clientKey}
                    className="border-l-2 border-oak-50 pl-4 ml-2 flex flex-col gap-3"
                  >
                    <p className="font-mono text-[10px] uppercase text-mute-soft">Subtarefa</p>
                    <ItemFields
                      item={sub}
                      statusOptions={statusOptions}
                      onChange={(patch) => updateItem(sub.clientKey, patch)}
                      onRemove={() => removeItem(sub.clientKey)}
                      compact
                    />
                  </h3>
                ))}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="self-start"
                  onClick={() => addSubtask(parent.clientKey)}
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                  Subtarefa
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      <div>
        <Button type="button" variant="primary" disabled={saving} onClick={save}>
          {saving ? "Salvando…" : "Salvar tarefas do modelo"}
        </Button>
      </div>
    </div>
  );
}

function ItemFields({
  item,
  statusOptions,
  onChange,
  onRemove,
  compact = false,
}: {
  item: EditorItem;
  statusOptions: TaskTemplateStatusOption[];
  onChange: (patch: Partial<EditorItem>) => void;
  onRemove: () => void;
  compact?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-2">
        <GripVertical className="w-4 h-4 text-mute-soft mt-2 shrink-0" strokeWidth={1.75} />
        <div className="flex-1 grid gap-3 md:grid-cols-2">
          <Field label="Título" htmlFor={`title-${item.clientKey}`}>
            <input
              id={`title-${item.clientKey}`}
              className={inputCn}
              value={item.title}
              onChange={(e) => onChange({ title: e.target.value })}
            />
          </Field>
          <Field label="Prazo D+N (dias)" htmlFor={`offset-${item.clientKey}`}>
            <input
              id={`offset-${item.clientKey}`}
              type="number"
              min={0}
              className={inputCn}
              value={item.due_offset_days}
              onChange={(e) => onChange({ due_offset_days: e.target.value })}
              placeholder="ex.: 3"
            />
          </Field>
          {!compact && (
            <div className="md:col-span-2">
              <Field label="Descrição" htmlFor={`desc-${item.clientKey}`}>
                <textarea
                  id={`desc-${item.clientKey}`}
                  rows={2}
                  className={textareaCn}
                  value={item.description}
                  onChange={(e) => onChange({ description: e.target.value })}
                />
              </Field>
            </div>
          )}
          <Field label="Status inicial" htmlFor={`status-${item.clientKey}`}>
            <select
              id={`status-${item.clientKey}`}
              className={inputCn}
              value={item.default_status}
              onChange={(e) => onChange({ default_status: e.target.value })}
            >
              <option value="">— padrão (a fazer) —</option>
              {statusOptions.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <button
          type="button"
          className="p-2 text-mute hover:text-critical rounded-sm"
          onClick={onRemove}
          aria-label="Remover"
        >
          <Trash2 className="w-4 h-4" strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
}

const inputCn =
  "w-full bg-card border border-line rounded px-3 py-2 text-sm text-ink-soft placeholder:text-mute-soft focus:outline-none focus:border-line-strong";
const textareaCn = `${inputCn} resize-y`;

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label
        htmlFor={htmlFor}
        className="block font-mono text-[10px] text-mute uppercase tracking-wide"
      >
        {label}
      </label>
      {children}
    </div>
  );
}