"use client";

import { useMemo, useState } from "react";
import { FinancialPrivacyMoneyInput } from "@/components/financial-privacy/FinancialPrivacyMoneyInput";
import type { ClientCustomFieldDefinitionRow } from "@/lib/validators/client-custom-field";

export type CustomFieldValuesState = Record<string, unknown>;

type Props = {
  definitions: ClientCustomFieldDefinitionRow[];
  values: CustomFieldValuesState;
  onChange: (next: CustomFieldValuesState) => void;
  disabled?: boolean;
  idPrefix?: string;
};

const inputClass =
  "w-full bg-card border border-line rounded px-3 py-2 text-sm text-ink-soft placeholder:text-mute-soft focus:outline-none focus:border-line-strong disabled:opacity-50";

export function ClientCustomFieldInputs({
  definitions,
  values,
  onChange,
  disabled = false,
  idPrefix = "cf",
}: Props): React.JSX.Element | null {
  const [multiDraft, setMultiDraft] = useState<Record<string, string[]>>({});

  const sorted = useMemo(
    () => [...definitions].sort((a, b) => a.sort_order - b.sort_order),
    [definitions],
  );

  if (sorted.length === 0) return null;

  function setField(key: string, raw: unknown) {
    onChange({ ...values, [key]: raw });
  }

  function toggleMulti(key: string, option: string) {
    const current = Array.isArray(values[key])
      ? (values[key] as string[])
      : (multiDraft[key] ?? []);
    const next = current.includes(option)
      ? current.filter((o) => o !== option)
      : [...current, option];
    setMultiDraft((d) => ({ ...d, [key]: next }));
    setField(key, next);
  }

  return (
    <div className="space-y-4">
      {sorted.map((def) => {
        const fid = `${idPrefix}-${def.field_key}`;
        const required = def.is_required;
        const val = values[def.field_key];

        switch (def.field_type) {
          case "long_text":
            return (
              <Field key={def.id} label={def.label} htmlFor={fid} required={required}>
                <textarea
                  id={fid}
                  rows={4}
                  disabled={disabled}
                  className={`${inputClass} resize-y`}
                  value={typeof val === "string" ? val : ""}
                  onChange={(e) => setField(def.field_key, e.target.value)}
                />
              </Field>
            );
          case "currency": {
            const numeric =
              val === undefined || val === null || val === ""
                ? null
                : Number(String(val).replace(",", "."));
            const safeNum = Number.isFinite(numeric) ? numeric : null;
            return (
              <Field key={def.id} label={def.label} htmlFor={fid} required={required}>
                <FinancialPrivacyMoneyInput
                  id={fid}
                  disabled={disabled}
                  required={required}
                  className={inputClass}
                  numericValue={safeNum}
                  onNumericValueChange={(n) =>
                    setField(def.field_key, n === null ? "" : String(n))
                  }
                  aria-required={required}
                />
              </Field>
            );
          }
          case "number":
            return (
              <Field key={def.id} label={def.label} htmlFor={fid} required={required}>
                <input
                  id={fid}
                  type="number"
                  step="any"
                  disabled={disabled}
                  className={inputClass}
                  value={val === undefined || val === null ? "" : String(val)}
                  onChange={(e) => setField(def.field_key, e.target.value)}
                />
              </Field>
            );
          case "date":
            return (
              <Field key={def.id} label={def.label} htmlFor={fid} required={required}>
                <input
                  id={fid}
                  type="date"
                  disabled={disabled}
                  className={inputClass}
                  value={typeof val === "string" ? val : ""}
                  onChange={(e) => setField(def.field_key, e.target.value)}
                />
              </Field>
            );
          case "select":
            return (
              <Field key={def.id} label={def.label} htmlFor={fid} required={required}>
                <select
                  id={fid}
                  disabled={disabled}
                  className={inputClass}
                  value={typeof val === "string" ? val : ""}
                  onChange={(e) => setField(def.field_key, e.target.value)}
                >
                  <option value="">Selecione…</option>
                  {(def.options ?? []).map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </Field>
            );
          case "multi_select": {
            const selected = Array.isArray(val)
              ? (val as string[])
              : (multiDraft[def.field_key] ?? []);
            return (
              <Field key={def.id} label={def.label} htmlFor={fid} required={required}>
                <MultiSelectButtons
                  options={def.options ?? []}
                  selected={selected}
                  disabled={disabled}
                  onToggle={(o) => toggleMulti(def.field_key, o)}
                />
              </Field>
            );
          }
          case "url":
            return (
              <Field key={def.id} label={def.label} htmlFor={fid} required={required}>
                <input
                  id={fid}
                  type="url"
                  inputMode="url"
                  disabled={disabled}
                  className={inputClass}
                  placeholder="https://"
                  value={typeof val === "string" ? val : ""}
                  onChange={(e) => setField(def.field_key, e.target.value)}
                />
              </Field>
            );
          case "text":
          default:
            return (
              <Field key={def.id} label={def.label} htmlFor={fid} required={required}>
                <input
                  id={fid}
                  type="text"
                  disabled={disabled}
                  className={inputClass}
                  value={typeof val === "string" ? val : ""}
                  onChange={(e) => setField(def.field_key, e.target.value)}
                />
              </Field>
            );
        }
      })}
    </div>
  );
}

function MultiSelectButtons({
  options,
  selected,
  disabled,
  onToggle,
}: {
  options: string[];
  selected: string[];
  disabled: boolean;
  onToggle: (opt: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const active = selected.includes(o);
        return (
          <button
            key={o}
            type="button"
            disabled={disabled}
            onClick={() => onToggle(o)}
            className={`px-3 py-1.5 rounded border text-sm ${
              active
                ? "border-oak bg-oak/10 text-ink"
                : "border-line text-mute hover:border-line-strong"
            } disabled:opacity-50`}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

function Field({
  label,
  htmlFor,
  required,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label
        htmlFor={htmlFor}
        className="block font-mono text-[10px] text-mute uppercase tracking-wide"
      >
        {label}
        {required && <span className="text-critical ml-1">*</span>}
      </label>
      {children}
    </div>
  );
}