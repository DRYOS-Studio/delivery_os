import { DryosSymbol } from "@/components/brand/DryosSymbol";
import { cn } from "@/lib/utils/cn";

type Props = {
  /** `md` = 32px (sidebar); `sm` = 28px (barra mobile). */
  size?: "sm" | "md";
  className?: string;
};

/** Quadrado de marca: mesmo tratamento do antigo “D” (`bg-ink` + símbolo `text-bg`). */
export function DryosBrandMark({
  size = "md",
  className,
}: Props): React.JSX.Element {
  return (
    <div
      className={cn(
        "rounded-sm shrink-0 flex items-center justify-center bg-ink text-bg",
        size === "sm" ? "w-7 h-7" : "w-8 h-8",
        className,
      )}
    >
      <DryosSymbol className="w-[70%] h-[70%]" />
    </div>
  );
}