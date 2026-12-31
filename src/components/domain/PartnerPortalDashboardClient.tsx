"use client";

import { ChevronDown } from "lucide-react";
import { useMemo, useState } from "react";
import { FinancialValue } from "@/components/financial-privacy/FinancialValue";
import { PartnerReferralWhatsAppButton } from "@/components/domain/PartnerReferralWhatsAppButton";
import { Pill } from "@/components/ui/Pill";
import { Card } from "@/components/ui/Card";
import type { PartnerPortalSnapshot } from "@/lib/db/queries/partner-portal";
import { formatDateBR } from "@/lib/utils/date";
import {
  clientJourneyVariant,
} from "@/lib/utils/client-journey-status";
import {
  comparePartnerPortalReferrals,
  partnerPortalJourneyLabel,
} from "@/lib/utils/partner-portal-journey";
import {
  computePartnerPortalMetrics,
  sumClientPending,
} from "@/lib/utils/partner-portal-metrics";
import { partnerCommissionLineStatus } from "@/lib/utils/partner-commission-line-status";
import { cn } from "@/lib/utils/cn";

type Props = {
  snapshot: PartnerPortalSnapshot;
  whatsappReferralUrl?: string | null;
  previewMode?: boolean;
  heading?: string;
  subheading?: string;
  loadError?: string | null;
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

function commissionHeadlineForReferral(
  ref: PartnerPortalSnapshot["referrals"][number],
): string | null {
  if (ref.commissionHeadline?.trim()) return ref.commissionHeadline.trim();
  if (ref.commissionRules && ref.commissionRules.length === 1) {
    return ref.commissionRules[0]?.headline ?? null;
  }
  if (ref.commissionRules && ref.commissionRules.length > 1) {
    return "Mais de uma comissão";
  }
  return null;
}

export function PartnerPortalDashboardClient({
  snapshot,
  whatsappReferralUrl,
  previewMode = false,
  heading,
  subheading,
  loadError,
}: Props): React.JSX.Element {
  const partnerName = snapshot.partner?.name ?? "Parceiro";
  const metrics = useMemo(() => computePartnerPortalMetrics(snapshot), [snapshot]);
  const sortedReferrals = useMemo(
    () => [...snapshot.referrals].sort(comparePartnerPortalReferrals),
    [snapshot.referrals],
  );
  const [openClientId, setOpenClientId] = useState<string | null>(null);

  if (loadError) {
    return (
      <div className="space-y-4 py-6 text-center">
        <p className="text-sm text-critical font-medium">
          Não foi possível carregar as comissões.
        </p>
        <p className="text-xs text-mute">{loadError}</p>
        <PartnerReferralWhatsAppButton
          href={whatsappReferralUrl}
          previewMode={previewMode}
        />
      </div>
    );
  }

  if (!snapshot.partner) {
    return (
      <div className="space-y-5 pb-10">
        <header className="space-y-1">
          <p className="font-mono text-[10px] text-mute uppercase tracking-wide">
            {heading ?? "Portal do parceiro"}
          </p>
          <h1 className="font-display text-2xl text-ink font-semibold">Olá</h1>
        </header>
        <Card className="p-6 text-center text-sm text-ink-soft">
          Não encontramos seu cadastro de parceiro. Fale com a Dryos.
        </Card>
        <PartnerReferralWhatsAppButton
          href={whatsappReferralUrl}
          previewMode={previewMode}
        />
      </div>
    );
  }

  const noReferrals = snapshot.referrals.length === 0;

  return (
    <div className="space-y-5 pb-10 max-w-full overflow-x-hidden">
      <header className="space-y-1">
        <p className="font-mono text-[10px] text-mute uppercase tracking-wide">
          {heading ?? "Portal do parceiro"}
        </p>
        <h1 className="font-display text-2xl text-ink font-semibold break-words">
          Olá, {partnerName}
        </h1>
        {subheading ? (
          <p className="text-sm text-mute">{subheading}</p>
        ) : null}
      </header>

      {noReferrals ? (
        <div className="space-y-4 text-center text-sm text-ink-soft px-2">
          <p>Você ainda não tem clientes indicados.</p>
          <p>
            Quando a Dryos vincular um cliente a você, ele aparece aqui com as
            comissões.
          </p>
          <PartnerReferralWhatsAppButton
            href={whatsappReferralUrl}
            previewMode={previewMode}
            className="mt-2"
          />
        </div>
      ) : (
        <>
          <Card className="p-4 space-y-2">
            <p className="font-mono text-[10px] text-mute uppercase">A receber</p>
            <p className="font-display text-3xl text-ink font-semibold tabular-nums">
              <FinancialValue kind="currency" value={metrics.pendingTotal} />
            </p>
            <NextPaymentCopy metrics={metrics} />
            {metrics.overdueTotal > 0 ? (
              <p className="text-sm text-warning">
                <FinancialValue kind="currency" value={metrics.overdueTotal} />{" "}
                com pagamento em atraso.
              </p>
            ) : null}
          </Card>

          <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-3">
            <Card className="p-4 min-w-0">
              <p className="font-mono text-[10px] text-mute uppercase">Recebido</p>
              <p className="font-display text-xl text-ink font-semibold mt-1 break-words">
                <FinancialValue kind="currency" value={metrics.paidTotal} />
              </p>
              <p className="text-sm text-mute mt-2">
                Em {metrics.currentYear}:{" "}
                <FinancialValue
                  kind="currency"
                  value={metrics.paidCurrentYear}
                />
              </p>
            </Card>
            <Card className="p-4 min-w-0">
              <p className="font-mono text-[10px] text-mute uppercase">
                Clientes ativos
              </p>
              <p className="font-display text-xl text-ink font-semibold mt-1">
                {metrics.activeClients}
              </p>
              {metrics.startingClients > 0 ? (
                <p className="text-sm text-mute mt-2">
                  {metrics.startingClients} em início
                </p>
              ) : null}
            </Card>
          </div>

          {metrics.showRecurringEstimate ? (
            <p className="text-sm text-mute">
              Comissão recorrente estimada por mês:{" "}
              <FinancialValue
                kind="currency"
                value={metrics.recurringEstimate}
              />
            </p>
          ) : (
            <p className="text-sm text-mute">
              Comissão gerada em {metrics.previousMonthLabel}:{" "}
              <FinancialValue
                kind="currency"
                value={metrics.previousMonthCommission}
              />
            </p>
          )}

          <PartnerReferralWhatsAppButton
            href={whatsappReferralUrl}
            previewMode={previewMode}
          />

          <div className="space-y-2">
            <h2 className="font-mono text-[10px] text-mute uppercase tracking-wide">
              Seus clientes ({snapshot.referrals.length})
            </h2>
            <ul className="divide-y divide-line border border-line rounded-lg bg-card">
              {sortedReferrals.map((ref) => {
                const pending = sumClientPending(ref.lines);
                const open = openClientId === ref.clientId;
                const commissionLine = commissionHeadlineForReferral(ref);
                return (
                  <li key={ref.referralId} className="min-w-0">
                    <button
                      type="button"
                      className="w-full text-left px-4 py-3 min-h-11 flex flex-col gap-1 hover:bg-surface/80 transition-colors"
                      aria-expanded={open}
                      onClick={() =>
                        setOpenClientId(open ? null : ref.clientId)
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setOpenClientId(open ? null : ref.clientId);
                        }
                      }}
                    >
                      <div className="flex flex-wrap items-center gap-2 justify-between">
                        <span className="font-medium text-ink break-words text-base">
                          {ref.clientName}
                        </span>
                        <Pill variant={clientJourneyVariant(ref.journeyStatus)}>
                          {partnerPortalJourneyLabel(ref.journeyStatus)}
                        </Pill>
                      </div>
                      {commissionLine ? (
                        <p className="text-sm text-mute break-words">
                          {commissionLine}
                        </p>
                      ) : null}
                      <p className="text-sm text-ink-soft">
                        A receber{" "}
                        <FinancialValue kind="currency" value={pending} />
                      </p>
                      <span className="text-sm text-oak inline-flex items-center gap-1">
                        {open ? "Ocultar histórico" : "Ver histórico"}
                        <ChevronDown
                          className={cn(
                            "w-4 h-4 transition-transform",
                            open && "rotate-180",
                          )}
                          strokeWidth={1.75}
                        />
                      </span>
                    </button>
                    {open ? (
                      <ClientHistory lines={ref.lines} rules={ref.commissionRules} />
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

function NextPaymentCopy({
  metrics,
}: {
  metrics: ReturnType<typeof computePartnerPortalMetrics>;
}): React.JSX.Element {
  const np = metrics.nextPayment;
  if (np.kind === "no_pending") {
    return (
      <p className="text-sm text-mute">Nenhum valor a receber no momento.</p>
    );
  }
  if (np.kind === "date_undefined") {
    return <p className="text-sm text-mute">Próximo pagamento: data a definir</p>;
  }
  if (np.kind === "none") {
    return (
      <p className="text-sm text-mute">
        Nenhuma data futura de pagamento cadastrada.
      </p>
    );
  }
  return (
    <p className="text-sm text-ink-soft">
      Próximo pagamento: {formatDateBR(np.date)} ·{" "}
      <FinancialValue kind="currency" value={np.total} /> nessa data
    </p>
  );
}

function ClientHistory({
  lines,
  rules,
}: {
  lines: PartnerPortalSnapshot["referrals"][number]["lines"];
  rules: PartnerPortalSnapshot["referrals"][number]["commissionRules"];
}): React.JSX.Element {
  if (lines.length === 0 && (!rules || rules.length === 0)) {
    return (
      <p className="px-4 pb-4 text-sm text-mute">
        Ainda não há comissões registradas para este cliente.
      </p>
    );
  }

  return (
    <div className="bg-surface/40">
      {rules && rules.length > 1 ? (
        <ul className="px-4 pb-2 space-y-1 border-t border-line pt-2">
          {rules.map((rule) => (
            <li key={rule.costId} className="text-sm text-mute break-words">
              {rule.headline}
              {rule.mode === "percent" && rule.commissionPercent != null ? (
                <>
                  {" "}
                  ·{" "}
                  <FinancialValue
                    kind="percent"
                    value={rule.commissionPercent}
                  />
                </>
              ) : null}
              {rule.mode === "fixed_monthly" &&
              rule.fixedMonthlyAmount != null ? (
                <>
                  {" "}
                  ·{" "}
                  <FinancialValue
                    kind="currency"
                    value={rule.fixedMonthlyAmount}
                  />
                  /mês
                </>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {lines.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-mute">
          Ainda não há comissões registradas para este cliente.
        </p>
      ) : (
        <ul className="px-4 pb-4 divide-y divide-line border-t border-line">
          {lines.map((line, idx) => {
            const status = partnerCommissionLineStatus(line);
            return (
              <li
                key={`${line.period}-${line.kind}-${idx}`}
                className="py-3 space-y-1 min-w-0"
              >
                <p className="text-sm font-medium text-ink flex flex-wrap items-center gap-2">
                  {line.period} · {kindLabel(line.kind)}
                  <Pill variant={status.variant}>{status.label}</Pill>
                </p>
                <p className="text-sm text-ink-soft">
                  Comissão:{" "}
                  <FinancialValue kind="currency" value={line.dueAmount} />
                  {line.paidAmount > 0 ? (
                    <>
                      {" "}
                      · Pago:{" "}
                      <FinancialValue kind="currency" value={line.paidAmount} />
                    </>
                  ) : null}
                  {line.pendingAmount > 0 ? (
                    <>
                      {" "}
                      · Pendente:{" "}
                      <FinancialValue
                        kind="currency"
                        value={line.pendingAmount}
                      />
                    </>
                  ) : null}
                </p>
                {line.paidAt ? (
                  <p className="text-xs text-mute">
                    Data de pagamento: {formatDateBR(line.paidAt)}
                  </p>
                ) : line.pendingAmount > 0 && line.dueDate ? (
                  <p className="text-xs text-mute">
                    Vencimento: {formatDateBR(line.dueDate)}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}