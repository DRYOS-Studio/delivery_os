import { DRYOS_SYMBOL_PATH, DRYOS_SYMBOL_VIEWBOX } from "@/components/brand/dryos-symbol-path";
import { cn } from "@/lib/utils/cn";

type Props = {
  className?: string;
};

/** Símbolo DRYOS — use com `text-bg` (ou outra cor) no contêiner. */
export function DryosSymbol({ className }: Props): React.JSX.Element {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={DRYOS_SYMBOL_VIEWBOX}
      className={cn("block", className)}
      fill="none"
      aria-hidden
    >
      <path
        fill="currentColor"
        fillRule="evenodd"
        d={DRYOS_SYMBOL_PATH}
      />
    </svg>
  );
}