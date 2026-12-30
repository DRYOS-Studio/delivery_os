"use client";

import { Eye, EyeOff } from "lucide-react";
import { useFinancialPrivacy } from "@/components/financial-privacy/FinancialPrivacyProvider";
import { cn } from "@/lib/utils/cn";

type Props = {
  className?: string;
  /** Visual compacto para barras estreitas (ex.: portal parceiro). */
  size?: "default" | "sm";
};

export function FinancialPrivacyToggle({
  className,
  size = "default",
}: Props): React.JSX.Element {
  const { hidden, toggle } = useFinancialPrivacy();
  const label = hidden ? "Mostrar valores" : "Esconder valores";
  const Icon = hidden ? EyeOff : Eye;

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={hidden}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex items-center justify-center rounded-sm text-mute hover:text-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage/60",
        size === "sm" ? "p-1.5" : "p-2",
        className,
      )}
    >
      <Icon
        className={size === "sm" ? "w-4 h-4" : "w-[18px] h-[18px]"}
        strokeWidth={1.75}
        aria-hidden
      />
    </button>
  );
}