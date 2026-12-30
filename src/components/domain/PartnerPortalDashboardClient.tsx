"use client";

import { HandCoins, Users } from "lucide-react";
import { FinancialValue } from "@/components/financial-privacy/FinancialValue";
import { Pill } from "@/components/ui/Pill";
import { Card } from "@/components/ui/Card";
import type { PartnerPortalSnapshot } from "@/lib/db/queries/partner-portal";
import { formatDateBR } from "@/lib/utils/date";
import {
  clientJourneyLabel,
  clientJourneyVariant,
} from "@/lib/utils/client-journey-status";
import { partnerCommissionLineStatus } from "@/lib/utils/partner-commission-line-status";

type Props = {
  snapshot: PartnerPortalSnapshot;
  heading?: string;
  subheading?: string;
};

function kindLabel(kind: string): string {
  switch (kind) {
    case "recebimento_comissao":
      return "Recebimento do cliente";
    case "recurso_mensal":
      return "Comissão mensal";
    case "indicacao_unica":
      return "Indicação (única)";
    case "ajuste_manual":
      return "Ajuste manual";
    default:
      return kind;
  }
}

export function PartnerPortalDashboardClient({
  snapshot,
  heading,
  subheading,
}: Props): React.JSX.Element {
  const partnerName = snapshot.partner?.name ?? "Parceiro";
  const hasPending = snapshot.totals.pending > 0;
  const day = snapshot.partner?.commissionPaymentDay;

  return (
    <div className="space-y-5 pb-10">
      <header className="space-y-1">
        <p className="font-mono text-[10px] text-mute uppercase tracking-wide">
          {heading ?? "Portal do parceiro"}
        </p>
        <h1 className="font-display text-2xl text-ink font-semibold">{partnerName}</h1>
        <p className="text-sm text-mute">
          {subheading ?? "Suas indicações e comissões — somente leitura."}
        </p>
      </header>

      <p className="text-sm text-ink-soft border border-line rounded bg-card px-4 py-3">
        {!hasPending ? (
          "Nenhuma comissão pendente no momento."
        ) : !day ? (
          "Próximo pagamento: data a definir"
        ) : snapshot.nextPayment.date ? (
          <>
            Próximo pagamento: {formatDateBR(snapshot.nextPayment.date)} ·{" "}
            <FinancialValue
              kind="currency"
              value={snapshot.nextPayment.total}
            />
          </>
        ) : (
          "Próximo pagamento: data a definir"
        )}
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="p-4">
          <p className="font-mono text-[10px] text-mute uppercase">A receber</p>
          <p className="font-display text-xl text-ink font-semibold mt-1">
            <FinancialValue kind="currency" value={snapshot.totals.pending} />
          </p>
        </Card>
        <Card className="p-4">
          <p className="font-mono text-[10px] text-mute uppercase">Já pago</p>
          <p className="font-display text-xl text-ink font-semibold mt-1">
            <FinancialValue kind="currency" value={snapshot.totals.paid} />
          </p>
        </Card>
        <Card className="p-4">
          <p className="font-mono text-[10px] text-mute uppercase">Total gerado</p>
          <p className="font-display text-xl text-ink font-semibold mt-1">
            <FinancialValue kind="currency" value={snapshot.totals.due} />
          </p>
        </Card>
      </div>

      {snapshot.referrals.length === 0 ? (
        <Card className="p-6 text-center text-mute text-sm">
          Nenhuma indicação vinculada à sua conta ainda. A DRYOS avisa quando houver
          novidades.
        </Card>
      ) : (
        <div className="space-y-4">
          {snapshot.referrals.map((ref) => (
            <Card key={ref.referralId} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-sage-deep" strokeWidth={1.75} />
                  <h2 className="font-display text-lg text-ink font-semibold">
                    {ref.clientName}
                  </h2>
                </div>
                <Pill variant={clientJourneyVariant(ref.journeyStatus)}>
                  {clientJourneyLabel(ref.journeyStatus)}
                </Pill>
              </div>
              {ref.lines.length === 0 ? (
                <p className="text-sm text-mute">Sem comissões neste período.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {ref.lines.map((line, idx) => {
                    const status = partnerCommissionLineStatus(line);
                    return (
                      <li
                        key={`${line.period}-${line.kind}-${line.label}-${idx}`}
                        className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                      >
                        <div>
                          <p className="text-sm text-ink font-medium flex flex-wrap items-center gap-2">
                            {line.label}
                            <Pill variant={status.variant}>{status.label}</Pill>
                          </p>
                          <p className="font-mono text-[10px] text-mute uppercase tracking-wide">
                            {kindLabel(line.kind)} · {line.period}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-3 text-sm">
                          <span>
                            Devido:{" "}
                            <strong className="text-ink">
                              <FinancialValue
                                kind="currency"
                                value={line.dueAmount}
                              />
                            </strong>
                          </span>
                          <span>
                            Pago:{" "}
                            <strong className="text-ink">
                              <FinancialValue
                                kind="currency"
                                value={line.paidAmount}
                              />
                            </strong>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <HandCoins
                              className="w-3.5 h-3.5 text-sage-deep"
                              strokeWidth={1.75}
                            />
                            Pendente:{" "}
                            <strong className="text-ink">
                              <FinancialValue
                                kind="currency"
                                value={line.pendingAmount}
                              />
                            </strong>
                          </span>
                          {line.pendingAmount > 0 &&
                          line.kind !== "ajuste_manual" ? (
                            <span className="text-xs text-mute w-full sm:w-auto">
                              Vencimento:{" "}
                              <strong className="text-ink">
                                {line.dueDate
                                  ? formatDateBR(line.dueDate)
                                  : "data a definir"}
                              </strong>
                            </span>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}