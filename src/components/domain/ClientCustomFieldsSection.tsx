"use client";

import { FinancialCustomFieldValue } from "@/components/financial-privacy/FinancialCustomFieldValue";
import type { ClientCustomFieldValueEntry } from "@/lib/db/queries/client-custom-fields";

export function ClientCustomFieldsSection({
  entries,
  isAdmin,
}: {
  entries: ClientCustomFieldValueEntry[];
  isAdmin: boolean;
}): React.JSX.Element | null {
  const visible = entries.filter(
    (e) => isAdmin || e.visibleToMembers,
  );
  const withValue = visible.filter((e) => e.value !== null);
  if (withValue.length === 0 && visible.length === 0) return null;

  return (
    <section className="mt-8 space-y-3">
      <h2 className="font-display text-lg font-semibold text-ink">Campos personalizados</h2>
      <FieldsDl entries={visible.length ? visible : withValue} />
    </section>
  );
}

function FieldsDl({ entries }: { entries: ClientCustomFieldValueEntry[] }) {
  if (entries.length === 0) {
    return (
      <p className="text-sm text-mute">Nenhum campo preenchido.</p>
    );
  }
  return (
    <dl className="bg-card border border-line rounded divide-y divide-line">
      {entries.map((e) => (
        <div key={e.fieldKey} className="px-4 py-3 grid gap-1 sm:grid-cols-3">
          <dt className="text-sm text-mute">{e.label}</dt>
          <dd className="sm:col-span-2 text-sm text-ink-soft">
            <FinancialCustomFieldValue fieldType={e.fieldType} value={e.value} />
          </dd>
        </div>
      ))}
    </dl>
  );
}