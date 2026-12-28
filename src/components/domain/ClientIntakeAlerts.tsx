"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import type { IntakeActionableAlert } from "@/lib/client-intake/pipeline";
import {
  copyRegistrationInvitationLinkAction,
  pauseRegistrationInvitationAction,
  regenerateRegistrationInvitationTokenAction,
} from "@/lib/actions/client-registration";

type Props = {
  alerts: IntakeActionableAlert[];
};

export function ClientIntakeAlerts({ alerts }: Props): React.JSX.Element | null {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  if (alerts.length === 0) return null;

  async function onPrimary(alert: IntakeActionableAlert): Promise<void> {
    setBusyId(alert.id);
    setMessage(null);
    if (alert.primaryInvitationId) {
      const kind = alert.primaryLabel.toLowerCase().includes("regerar")
        ? "regenerate"
        : "copy";
      if (kind === "regenerate") {
        const result = await regenerateRegistrationInvitationTokenAction(
          alert.primaryInvitationId,
        );
        if (result.ok) {
          await navigator.clipboard.writeText(result.data.registrationUrl);
          setMessage("Novo link gerado e copiado.");
          router.refresh();
        } else {
          setMessage(result.error);
        }
      } else {
        const result = await copyRegistrationInvitationLinkAction(
          alert.primaryInvitationId,
        );
        if (result.ok) {
          await navigator.clipboard.writeText(result.data.registrationUrl);
          setMessage("Link copiado.");
        } else {
          setMessage(result.error);
        }
      }
    } else if (alert.primaryHref) {
      router.push(alert.primaryHref);
    }
    setBusyId(null);
  }

  async function onSecondary(alert: IntakeActionableAlert): Promise<void> {
    if (!alert.secondaryInvitationId) return;
    const reason = window.prompt("Motivo da pausa (texto simples):");
    if (!reason?.trim()) return;
    setBusyId(alert.id);
    const result = await pauseRegistrationInvitationAction(
      alert.secondaryInvitationId,
      reason.trim(),
    );
    if (!result.ok) setMessage(result.error);
    else router.refresh();
    setBusyId(null);
  }

  return (
    <div className="space-y-2 mb-6">
      {message && (
        <p className="text-sm text-mute font-mono text-[11px]">{message}</p>
      )}
      {alerts.map((alert) => (
        <Card
          key={alert.id}
          className="p-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-warning/40 bg-warning-bg/30"
        >
          <p className="text-sm text-ink-soft">{alert.message}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={busyId === alert.id}
              onClick={() => void onPrimary(alert)}
            >
              {alert.primaryLabel}
            </Button>
            {alert.secondaryLabel && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busyId === alert.id}
                onClick={() => void onSecondary(alert)}
              >
                {alert.secondaryLabel}
              </Button>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}