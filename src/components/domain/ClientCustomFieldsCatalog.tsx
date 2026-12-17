"use client";

import { Archive, ArchiveRestore, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import {
  archiveClientCustomFieldDefinitionAction,
  createClientCustomFieldDefinitionAction,
  updateClientCustomFieldDefinitionAction,
} from "@/lib/actions/client-custom-fields";
import {
  CLIENT_CUSTOM_FIELD_TYPES,
  type ClientCustomFieldDefinitionRow,
  type ClientCustomFieldType,
} from "@/lib/validators/client-custom-field";

const TYPE_LABELS: Record<ClientCustomFieldType, string> = {
  text: "Texto",
  long_text: "Texto longo",
  number: "Número",
  currency: "Moeda",
  date: "Data",
  select: "Seleção",
  multi_select: "Seleção múltipla",
  url: "URL",
};

export function ClientCustomFieldsCatalog({
  fields,
}: {
  fields: ClientCustomFieldDefinitionRow[];
}): React.JSX.Element {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [editingId, setEditingId] = useState<string | null>(null);

  const [newKey, setNewKey] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [newType, setNewType] = useState<ClientCustomFieldType>("text");
  const [newOptions, setNewOptions] = useState("");
  const [newRequired, setNewRequired] = useState(false);
  const [newMembers, setNewMembers] = useState(false);
  const [newRegistration, setNewRegistration] = useState(false);

  function parseOptions(raw: string): string[] | undefined {
    const lines = raw
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    return lines.length ? lines : undefined;
  }

  function createField() {
    setError(null);
    startTransition(async () => {
      const r = await createClientCustomFieldDefinitionAction({
        field_key: newKey.trim(),
        label: newLabel.trim(),
        field_type: newType,
        options: parseOptions(newOptions),
        is_required: newRequired,
        visible_to_members: newMembers,
        show_in_registration: newRegistration,
      });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setNewKey("");
      setNewLabel("");
      setNewOptions("");
      setNewRequired(false);
      setNewMembers(false);
      setNewRegistration(false);
      router.refresh();
    });
  }

  function saveEdit(field: ClientCustomFieldDefinitionRow, form: FormData) {
    setError(null);
    const label = String(form.get("label") ?? "").trim();
    const sortOrder = Number(form.get("sort_order"));
    const optionsRaw = String(form.get("options") ?? "");
    const isRequired = form.get("is_required") === "on";
    const visibleToMembers = form.get("visible_to_members") === "on";
    const showInRegistration = form.get("show_in_registration") === "on";

    startTransition(async () => {
      const r = await updateClientCustomFieldDefinitionAction(field.id, {
        label,
        sort_order: Number.isFinite(sortOrder) ? sortOrder : field.sort_order,
        options:
          field.field_type === "select" || field.field_type === "multi_select"
            ? parseOptions(optionsRaw)
            : undefined,
        is_required: isRequired,
        visible_to_members: visibleToMembers,
        show_in_registration: showInRegistration,
      });
      if (!r.ok) setError(r.error);
      else {
        setEditingId(null);
        router.refresh();
      }
    });
  }

  function toggleArchive(id: string, archived: boolean) {
    startTransition(async () => {
      const r = await archiveClientCustomFieldDefinitionAction(id, archived);
      if (!r.ok) setError(r.error);
      else router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <AdminCard title="Novo campo">
        <div className="grid gap-3 md:grid-cols-2">
          <LabeledInput label="Chave (imutável)" value={newKey} onChange={setNewKey} placeholder="especialidade_clinica" />
          <LabeledInput label="Rótulo" value={newLabel} onChange={setNewLabel} placeholder="Especialidade clínica" />
          <div className="space-y-1">
            <span className="block font-mono text-[10px] text-mute uppercase">Tipo (imutável)</span>
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value as ClientCustomFieldType)}
              disabled={isPending}
              className="w-full bg-card border border-line rounded px-3 py-2 text-sm"
            >
              {CLIENT_CUSTOM_FIELD_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>
          {(newType === "select" || newType === "multi_select") && (
            <div className="md:col-span-2 space-y-1">
              <span className="block font-mono text-[10px] text-mute uppercase">Opções (uma por linha)</span>
              <textarea
                value={newOptions}
                onChange={(e) => setNewOptions(e.target.value)}
                rows={4}
                className="w-full bg-card border border-line rounded px-3 py-2 text-sm"
              />
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-4 mt-3 text-sm">
          <Toggle label="Obrigatório" checked={newRequired} onChange={setNewRequired} />
          <Toggle label="Visível a membros" checked={newMembers} onChange={setNewMembers} />
          <Toggle label="Autocadastro" checked={newRegistration} onChange={setNewRegistration} />
        </div>
        <Button type="button" variant="sage" className="mt-4" disabled={isPending} onClick={createField}>
          <Plus className="w-4 h-4" strokeWidth={1.75} />
          Criar campo
        </Button>
      </AdminCard>

      {error && (
        <p className="text-critical text-xs" role="alert">
          {error}
        </p>
      )}

      <div className="bg-card border border-line rounded shadow-sm overflow-hidden">
        <ul className="divide-y divide-line">
          {fields.map((f) => (
            <li key={f.id} className="px-4 py-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2 justify-between">
                <div className="min-w-0">
                  <span className="font-medium text-ink">{f.label}</span>
                  <span className="font-mono text-[10px] text-mute-soft ml-2">{f.field_key}</span>
                  <Pill variant="neutral" className="ml-2">
                    {TYPE_LABELS[f.field_type]}
                  </Pill>
                  {f.archived_at && <Pill variant="neutral">Arquivado</Pill>}
                  {f.is_required && <Pill variant="warning">Obrigatório</Pill>}
                </div>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setEditingId(editingId === f.id ? null : f.id)}
                  >
                    Editar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => toggleArchive(f.id, !f.archived_at)}
                    disabled={isPending}
                  >
                    {f.archived_at ? (
                      <ArchiveRestore className="w-3.5 h-3.5" strokeWidth={1.75} />
                    ) : (
                      <Archive className="w-3.5 h-3.5" strokeWidth={1.75} />
                    )}
                    {f.archived_at ? "Restaurar" : "Arquivar"}
                  </Button>
                </div>
              </div>
              {editingId === f.id && (
                <form
                  className="grid gap-3 md:grid-cols-2 border-t border-line pt-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveEdit(f, new FormData(e.currentTarget));
                  }}
                >
                  <LabeledInput name="label" label="Rótulo" defaultValue={f.label} />
                  <LabeledInput name="sort_order" label="Ordem" defaultValue={String(f.sort_order)} />
                  {(f.field_type === "select" || f.field_type === "multi_select") && (
                    <div className="md:col-span-2 space-y-1">
                      <span className="block font-mono text-[10px] text-mute uppercase">Opções</span>
                      <textarea
                        name="options"
                        rows={4}
                        defaultValue={(f.options ?? []).join("\n")}
                        className="w-full bg-card border border-line rounded px-3 py-2 text-sm"
                      />
                    </div>
                  )}
                  <div className="md:col-span-2 flex flex-wrap gap-4">
                    <label className="flex items-center gap-2 text-sm">
                      <input name="is_required" type="checkbox" defaultChecked={f.is_required} />
                      Obrigatório
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input name="visible_to_members" type="checkbox" defaultChecked={f.visible_to_members} />
                      Visível a membros
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input name="show_in_registration" type="checkbox" defaultChecked={f.show_in_registration} />
                      Autocadastro
                    </label>
                  </div>
                  <Button type="submit" variant="primary" size="sm" disabled={isPending}>
                    Salvar alterações
                  </Button>
                </form>
              )}
            </li>
          ))}
          {fields.length === 0 && (
            <li className="px-4 py-8 text-center text-sm text-mute">Nenhum campo cadastrado.</li>
          )}
        </ul>
      </div>
    </div>
  );
}

function AdminCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-card border border-line rounded p-5 space-y-2">
      <h3 className="font-display text-base font-semibold text-ink">{title}</h3>
      {children}
    </div>
  );
}

function LabeledInput(
  props:
    | {
        label: string;
        value: string;
        onChange: (v: string) => void;
        placeholder?: string;
      }
    | {
        label: string;
        name: string;
        defaultValue: string;
      },
) {
  if ("onChange" in props) {
    return (
      <div className="space-y-1">
        <span className="block font-mono text-[10px] text-mute uppercase">{props.label}</span>
        <input
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          placeholder={props.placeholder}
          className="w-full bg-card border border-line rounded px-3 py-2 text-sm"
        />
      </div>
    );
  }
  return (
    <div className="space-y-1">
      <span className="block font-mono text-[10px] text-mute uppercase">{props.label}</span>
      <input
        name={props.name}
        defaultValue={props.defaultValue}
        className="w-full bg-card border border-line rounded px-3 py-2 text-sm"
      />
    </div>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}