import type { ReactNode } from "react";
import { Pill, type PillVariant } from "@/components/ui/Pill";
import { cn } from "@/lib/utils/cn";

type Props = {
  label: string;
  value: number | string | ReactNode;
  hint?: ReactNode;
  variant?: PillVariant;
  size?: "default" | "lg";
};

export function metricStatusPillLabel(variant: PillVariant): string {
  if (variant === "sage") return "ok";
  if (variant === "warning") return "atenção";
  if (variant === "critical") return "crítico";
  return "";
}

export function MetricCard({
  label,
  value,
  hint,
  variant,
  size = "default",
}: Props) {
  return (
    <div className="flex flex-col gap-1 p-4 md:p-5 bg-surface border border-line rounded-sm min-w-0">
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono text-[10px] uppercase tracking-wide text-mute truncate">
          {label}
        </p>
        {variant && (
          <Pill variant={variant}>{metricStatusPillLabel(variant)}</Pill>
        )}
      </div>
      <p
        className={cn(
          "font-display font-semibold text-ink break-words",
          size === "lg"
            ? "text-3xl md:text-4xl"
            : "text-2xl md:text-3xl",
        )}
      >
        {value}
      </p>
      {hint && <p className="text-xs text-mute">{hint}</p>}
    </div>
  );
}
