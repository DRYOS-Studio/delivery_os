"use client";

import { useTaskStatusCatalog } from "@/components/domain/TaskStatusCatalogContext";
import { activeStatusOptions } from "@/lib/tasks/task-status-catalog";

type Props = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
  includeInactiveKey?: string | undefined;
};

export function TaskStatusSelect({
  id = "status",
  value,
  onChange,
  disabled,
  className,
  includeInactiveKey,
}: Props): React.JSX.Element {
  const catalog = useTaskStatusCatalog();
  const options = activeStatusOptions(catalog);
  const inactive =
    includeInactiveKey &&
    !options.some((o) => o.key === includeInactiveKey)
      ? catalog.find((c) => c.key === includeInactiveKey)
      : null;

  return (
    <select
      id={id}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={className}
    >
      {inactive ? (
        <option value={inactive.key}>{inactive.label} (inativo)</option>
      ) : null}
      {options.map((o) => (
        <option key={o.key} value={o.key}>
          {o.label}
        </option>
      ))}
    </select>
  );
}