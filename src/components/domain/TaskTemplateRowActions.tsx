"use client";

import { Copy, Archive, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  archiveTaskTemplateAction,
  duplicateTaskTemplateAction,
  restoreTaskTemplateAction,
} from "@/lib/actions/task-templates";

export function TaskTemplateRowActions({
  id,
  archived,
}: {
  id: string;
  archived: boolean;
}): React.JSX.Element {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<{ ok: boolean }>) => {
    setBusy(true);
    await fn();
    setBusy(false);
    router.refresh();
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={busy}
        onClick={() => void run(() => duplicateTaskTemplateAction(id))}
      >
        <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
        Duplicar
      </Button>
      {archived ? (
        <Button
          type="button"
          variant="sage"
          size="sm"
          disabled={busy}
          onClick={() => void run(() => restoreTaskTemplateAction(id))}
        >
          <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
          Restaurar
        </Button>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => void run(() => archiveTaskTemplateAction(id))}
        >
          <Archive className="w-3.5 h-3.5" strokeWidth={1.75} />
          Arquivar
        </Button>
      )}
    </div>
  );
}