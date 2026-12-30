import Link from "next/link";
import { MetricCard, metricStatusPillLabel } from "@/components/ui/MetricCard";
import { Pill } from "@/components/ui/Pill";
import type { ClientChargeHighlight } from "@/lib/client-financial/charge-highlight";
import type { EnrichedClientFinancialSummary } from "@/lib/client-financial/enriched-client-financial-types";
import {
  formatRecurringMarginListLabel,
  formatRecurringMarginProjectedListHint,
  formatRecurringMarginProjectedOverviewLabel,
  recurringMarginMetricVariant,
  recurringMarginPillVariant,
  recurringMarginProjectedPillVariant,
} from "@/lib/client-financial/recurring-margin-display";
import {
  formatRecurringMarginPct,
  type RecurringMarginResult,
} from "@/lib/client-financial/recurring-margin";
import { formatTenureLabel } from "@/lib/utils/client-financial-helpers";
import { formatDateBR } from "@/lib/utils/date";
import { formatMoneyBR } from "@/lib/utils/money";

type Props = {
  clientId: string;
  financial: EnrichedClientFinancialSummary;
  compact?: boolean;
  financialHidden: boolean;
};

/** CAC e Recebido/CAC só no bloco “Mais detalhes” quando há CAC cadastrado. */
export function showCacInFinancialDetails(cacTotal: number): boolean {
  return cacTotal > 0;
}

const CHARGE_TYPE_LABEL: Record<string, string> = {
  mensalidade: "Mensalidade",
  implantacao: "Implantação",
  avulsa: "Avulsa",
};

export function ClientFinancialOverview({
  clientId,
  financial,
  compact = false,
  financialHidden,
}: Props): React.JSX.Element {
  if (compact) {
    return (
      <ClientFinancialCompact
        financial={financial}
        financialHidden={financialHidden}
      />
    );
  }

  const tenureLabel = formatTenureLabel(financial.tenureStartDate);
  const margin = financial.recurringMargin;
  const moneyOpts = { hidden: financialHidden };

  return (
    <section className="mb-7" data-testid="client-financial-overview">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
        <h2 className="font-display text-lg font-semibold text-ink">
          Visão financeira
        </h2>
        <p className="font-mono text-[10px] uppercase tracking-wide text-mute">
          {financial.activeOperationsCount}{" "}
          {financial.activeOperationsCount === 1
            ? "operação ativa"
            : "operações ativas"}{" "}
          · custos via mesma regra da aba Custos · total recebido = cobranças
          pagas
        </p>
      </div>

      {financial.contractMrrMismatch && (
        <div className="mb-4 bg-warning-bg border border-warning/40 rounded-lg px-4 py-3 text-sm text-ink-soft">
          <p className="font-medium text-ink">
            Contrato e MRR das operações não batem
          </p>
          <p className="mt-1 text-mute">
            Soma dos contratos vigentes:{" "}
            {formatMoneyBR(financial.contractMonthlyTotal, moneyOpts)} · MRR nas
            operações: {formatMoneyBR(financial.mrrTotal, moneyOpts)}
            {financial.contractMrrDelta !== null && (
              <>
                {" "}
                (diferença{" "}
                {formatMoneyBR(financial.contractMrrDelta, moneyOpts)})
              </>
            )}
            .{" "}
            <Link
              href={`/clients/${clientId}/contratos`}
              className="text-oak hover:underline"
            >
              Ver contratos
            </Link>
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard
          label="MRR"
          value={formatMoneyBR(financial.mrrTotal, moneyOpts)}
          variant="sage"
          hint="Operações ativas"
        />
        <RecurringMarginCard
          margin={margin}
          internalMonthlyCost={financial.internalMonthlyCost}
          financialHidden={financialHidden}
        />
        <ChargeHighlightCard
          highlight={financial.chargeHighlight}
          financialHidden={financialHidden}
        />
        <MetricCard
          label="Total recebido"
          value={formatMoneyBR(financial.ltvReceived, moneyOpts)}
          variant="sage"
          hint={
            tenureLabel
              ? `${tenureLabel} de casa`
              : financial.tenureStartDate
                ? `Desde ${formatDateBR(financial.tenureStartDate)}`
                : "Sem data de início"
          }
        />
      </div>

      <p className="mt-3 text-sm">
        <Link
          href={`/clients/${clientId}/cobrancas`}
          className="text-oak hover:underline font-medium"
        >
          Ver cobranças →
        </Link>
      </p>

      <details className="mt-4 group rounded-sm border border-line bg-surface">
        <summary className="cursor-pointer list-none px-4 py-3 font-medium text-sm text-ink select-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-oak [&::-webkit-details-marker]:hidden">
          <span className="text-oak group-open:hidden">Mais detalhes</span>
          <span className="text-oak hidden group-open:inline">Menos detalhes</span>
        </summary>
        <div className="px-4 pb-4 pt-0 space-y-4 text-sm border-t border-line">
          {margin.kind === "ok" && (
            <MarginBreakdownSection
              margin={margin}
              financialHidden={financialHidden}
            />
          )}

          <FinancialDetailsBlock title="Parcelas futuras previstas">
            {financial.plannedFutureCharges.length === 0 ? (
              <p className="text-mute text-xs">
                Nenhuma parcela prevista em aberto.
              </p>
            ) : (
              <ul className="space-y-1 text-xs text-ink-soft">
                {financial.plannedFutureCharges.map((c, i) => (
                  <li key={`${c.dueDate}-${c.chargeType}-${i}`}>
                    {formatDateBR(c.dueDate)} ·{" "}
                    {formatMoneyBR(c.amount, moneyOpts)} ·{" "}
                    {CHARGE_TYPE_LABEL[c.chargeType] ?? c.chargeType}
                  </li>
                ))}
              </ul>
            )}
          </FinancialDetailsBlock>

          {showCacInFinancialDetails(financial.cacTotal) && (
            <FinancialDetailsBlock title="CAC">
              <p className="text-xs text-ink-soft">
                CAC {formatMoneyBR(financial.cacTotal, moneyOpts)} · Recebido /
                CAC{" "}
                {financial.ltvCacRatio !== null
                  ? `${financial.ltvCacRatio.toLocaleString("pt-BR", {
                      maximumFractionDigits: 2,
                    })}×`
                  : "—"}
              </p>
            </FinancialDetailsBlock>
          )}
        </div>
      </details>
    </section>
  );
}

function FinancialDetailsBlock({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <section>
      <h3 className="font-mono text-[10px] uppercase tracking-wide text-mute mb-2">
        {title}
      </h3>
      {children}
    </section>
  );
}

function RecurringMarginCard({
  margin,
  internalMonthlyCost,
  financialHidden,
}: {
  margin: RecurringMarginResult;
  internalMonthlyCost: number | null;
  financialHidden: boolean;
}): React.JSX.Element {
  const moneyOpts = { hidden: financialHidden };
  const marginDisplayOpts = { financialHidden };

  if (margin.kind === "internal") {
    return (
      <MetricCard
        label="Custo interno mensal"
        value={formatMoneyBR(internalMonthlyCost ?? 0, moneyOpts)}
        hint="Cliente interno DRYOS"
      />
    );
  }

  if (margin.kind === "no_mrr") {
    return (
      <MetricCard
        label="Margem recorrente"
        value="—"
        hint="Sem MRR nas operações ativas"
      />
    );
  }

  if (margin.kind === "tax_unconfigured") {
    return (
      <MetricCard
        label="Margem recorrente"
        value="—"
        hint="Imposto não configurado"
      />
    );
  }

  const hintParts: string[] = [
    formatRecurringMarginPct(margin.pct, moneyOpts),
    "antes dos custos internos da Dryos",
  ];
  if (!margin.hasDirectCost) {
    hintParts.push("Sem custo direto cadastrado");
  }
  const projectedLabel = formatRecurringMarginProjectedOverviewLabel(
    margin,
    marginDisplayOpts,
  );
  if (margin.projected) {
    hintParts.push(
      `Projetada ${formatMoneyBR(margin.projected.value, moneyOpts)} a partir de ${formatDateBR(margin.projected.effectiveFrom)}`,
    );
  }

  const variant = recurringMarginMetricVariant(margin);
  const projectedVariant = recurringMarginProjectedPillVariant(margin);
  return (
    <div className="flex flex-col gap-1 p-4 md:p-5 bg-surface border border-line rounded-sm min-w-0">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="font-mono text-[10px] uppercase tracking-wide text-mute truncate">
          Margem recorrente
        </p>
        <div className="flex flex-wrap items-center gap-1">
          {variant ? (
            <Pill variant={variant}>{metricStatusPillLabel(variant)}</Pill>
          ) : null}
          {projectedLabel ? (
            <Pill variant={projectedVariant}>{projectedLabel}</Pill>
          ) : null}
        </div>
      </div>
      <p className="font-display font-semibold text-ink text-2xl md:text-3xl break-words">
        {formatMoneyBR(margin.value, moneyOpts)}
      </p>
      <p className="text-xs text-mute">{hintParts.join(" · ")}</p>
    </div>
  );
}

function ChargeHighlightCard({
  highlight,
  financialHidden,
}: {
  highlight: ClientChargeHighlight;
  financialHidden: boolean;
}): React.JSX.Element {
  const moneyOpts = { hidden: financialHidden };

  if (highlight.kind === "overdue") {
    return (
      <MetricCard
        label="Em atraso"
        value={formatMoneyBR(highlight.amount, moneyOpts)}
        variant="warning"
        hint="Cobranças com vencimento ultrapassado"
      />
    );
  }
  if (highlight.kind === "next") {
    return (
      <MetricCard
        label="Próxima cobrança"
        value={formatMoneyBR(highlight.amount, moneyOpts)}
        hint={formatDateBR(highlight.dueDate)}
      />
    );
  }
  return (
    <MetricCard
      label="Cobranças em aberto"
      value="—"
      hint="Nenhuma cobrança pendente no momento"
    />
  );
}

function MarginBreakdownSection({
  margin,
  financialHidden,
}: {
  margin: Extract<RecurringMarginResult, { kind: "ok" }>;
  financialHidden: boolean;
}): React.JSX.Element {
  const moneyOpts = { hidden: financialHidden };
  const b = margin.breakdown;
  const directOnly = b.directCosts - b.allocations;
  const lines = [
    { label: "MRR", value: b.mrr, sign: "" as const },
    { label: "Imposto (sobre MRR)", value: b.taxOnMrr, sign: "−" as const },
    { label: "Custos diretos", value: directOnly, sign: "−" as const },
    { label: "Alocações", value: b.allocations, sign: "−" as const },
    { label: "Comissão", value: b.commission, sign: "−" as const },
    { label: "Margem recorrente", value: margin.value, sign: "=" as const },
  ];

  return (
    <FinancialDetailsBlock title="Composição da margem">
      <ul className="space-y-1 text-xs font-mono text-ink-soft">
        {lines.map((row) => (
          <li key={row.label} className="flex justify-between gap-4">
            <span>
              {row.sign ? `${row.sign} ` : ""}
              {row.label}
            </span>
            <span className="text-ink">{formatMoneyBR(row.value, moneyOpts)}</span>
          </li>
        ))}
        <li className="flex justify-between gap-4 pt-1 border-t border-line text-ink">
          <span>Em % do MRR</span>
          <span>{formatRecurringMarginPct(margin.pct, moneyOpts)}</span>
        </li>
      </ul>
    </FinancialDetailsBlock>
  );
}

export function RecurringMarginListIndicators({
  margin,
  withMarginLabelPrefix = false,
  financialHidden,
}: {
  margin: RecurringMarginResult;
  /** Só no compacto mobile; a coluna da tabela já tem o título. */
  withMarginLabelPrefix?: boolean;
  financialHidden: boolean;
}): React.JSX.Element {
  const marginDisplayOpts = { financialHidden };
  const projectedHint = formatRecurringMarginProjectedListHint(
    margin,
    marginDisplayOpts,
  );
  const marginLabel = formatRecurringMarginListLabel(margin, marginDisplayOpts);
  const pillText = withMarginLabelPrefix
    ? `Margem recorrente ${marginLabel}`
    : marginLabel;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Pill variant={recurringMarginPillVariant(margin)}>{pillText}</Pill>
      {projectedHint ? (
        <span title="Margem projetada abaixo de 55%">
          <Pill variant="warning">{projectedHint}</Pill>
        </span>
      ) : null}
    </span>
  );
}

export function ClientFinancialCompact({
  financial,
  financialHidden,
}: {
  financial: EnrichedClientFinancialSummary;
  financialHidden: boolean;
}): React.JSX.Element {
  const moneyOpts = { hidden: financialHidden };
  const margin = financial.recurringMargin;
  return (
    <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-mute">
      <span>MRR {formatMoneyBR(financial.mrrTotal, moneyOpts)}</span>
      <span aria-hidden>·</span>
      <span>Total recebido {formatMoneyBR(financial.ltvReceived, moneyOpts)}</span>
      <span aria-hidden>·</span>
      {margin.kind === "internal" ? (
        <span>
          Custo interno{" "}
          {formatMoneyBR(financial.internalMonthlyCost ?? 0, moneyOpts)}
        </span>
      ) : (
        <RecurringMarginListIndicators
          margin={margin}
          withMarginLabelPrefix
          financialHidden={financialHidden}
        />
      )}
      {financial.contractMrrMismatch && (
        <span title="Contrato vigente ≠ soma MRR">
          <Pill variant="warning">Contrato ≠ MRR</Pill>
        </span>
      )}
    </div>
  );
}