"use client";

import { X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/Button";

const inputCn =
  "w-full rounded border border-line bg-card px-3 py-2 text-sm text-ink focus:outline-none focus:ring-1 focus:ring-sage";

type DialogShellProps = {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  busy?: boolean;
  onClose: () => void;
};

type PromptProps = DialogShellProps & {
  mode: "prompt";
  promptLabel: string;
  promptPlaceholder?: string;
  minLength?: number;
  initialValue?: string;
  onConfirm: (value: string) => void;
};

type ConfirmProps = DialogShellProps & {
  mode: "confirm";
  children?: React.ReactNode;
  confirmDisabled?: boolean;
  onConfirm: () => void;
};

export type IntakeActionDialogProps = PromptProps | ConfirmProps;

export function IntakeActionDialog(props: IntakeActionDialogProps): React.JSX.Element | null {
  const { open, title, busy, onClose } = props;
  const titleId = useId();
  const [promptValue, setPromptValue] = useState(
    props.mode === "prompt" ? (props.initialValue ?? "") : "",
  );

  useEffect(() => {
    if (open && props.mode === "prompt") {
      setPromptValue(props.initialValue ?? "");
    }
  }, [open, props.mode, props.mode === "prompt" ? props.initialValue : null]);

  if (!open) return null;

  const confirmDisabled =
    busy ||
    (props.mode === "confirm" && props.confirmDisabled === true) ||
    (props.mode === "prompt" &&
      promptValue.trim().length < (props.minLength ?? 1));

  function handleConfirm(): void {
    if (props.mode === "prompt") {
      props.onConfirm(promptValue.trim());
    } else {
      props.onConfirm();
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        className="absolute inset-0 bg-ink/40"
        aria-label="Fechar"
        onClick={onClose}
      />
      <div
        className="relative bg-card border border-line rounded-lg shadow-lg w-full max-w-md p-6 flex flex-col gap-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="flex items-start gap-2">
          <h2 id={titleId} className="font-display text-lg text-ink font-semibold">
            {title}
          </h2>
          <button
            type="button"
            className="ml-auto p-1 text-mute hover:text-ink"
            onClick={onClose}
            disabled={busy}
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
        {props.description && (
          <p className="text-sm text-mute whitespace-pre-line">{props.description}</p>
        )}
        {props.mode === "confirm" && props.children}
        {props.mode === "prompt" && (
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-mono text-[10px] uppercase text-mute">
              {props.promptLabel}
            </span>
            <textarea
              className={inputCn}
              rows={3}
              value={promptValue}
              placeholder={props.promptPlaceholder}
              onChange={(e) => setPromptValue(e.target.value)}
              disabled={busy}
            />
          </label>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={busy}>
            {props.cancelLabel ?? "Cancelar"}
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={confirmDisabled}
            onClick={handleConfirm}
          >
            {props.confirmLabel ?? "Confirmar"}
          </Button>
        </div>
      </div>
    </div>
  );
}