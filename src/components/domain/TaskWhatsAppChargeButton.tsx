"use client";

import { MessageCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { sendTaskWhatsAppChargeAction } from "@/lib/actions/task-whatsapp";

export function TaskWhatsAppChargeButton({
  taskId,
  disabled,
}: {
  taskId: string;
  disabled?: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function onCharge() {
    if (!window.confirm("Enviar cobrança desta tarefa por WhatsApp aos responsáveis?")) {
      return;
    }
    setPending(true);
    setMessage(null);
    const result = await sendTaskWhatsAppChargeAction(taskId);
    setPending(false);
    if (result.ok) {
      const { sent, skipped, failed } = result.data;
      if (sent > 0) {
        setMessage(`WhatsApp enviado para ${sent} responsável(is).`);
      } else if (skipped > 0) {
        setMessage("Envio ignorado (Zernio não configurado).");
      } else if (failed > 0) {
        setMessage("Não foi possível enviar para nenhum responsável.");
      } else {
        setMessage("Nenhum envio realizado.");
      }
    } else {
      setMessage(result.error);
    }
  }

  return (
    <div className="space-y-1">
      <Button
        type="button"
        variant="ghost"
        disabled={disabled || pending}
        onClick={() => void onCharge()}
        className="text-oak"
      >
        <MessageCircle className="w-4 h-4 mr-1.5" strokeWidth={1.75} />
        {pending ? "Enviando…" : "Cobrar por WhatsApp"}
      </Button>
      {message && <p className="text-xs text-mute font-mono">{message}</p>}
    </div>
  );
}