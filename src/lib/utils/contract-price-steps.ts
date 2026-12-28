export type ContractPriceStepSlice = {
  effectiveFrom: string;
  monthlyAmount: number;
};

/** Valor mensal vigente na competência (1º dia do mês), pelo degrau mais recente com effective_from <= competência. */
export function monthlyAmountForCompetence(
  competenceIso: string,
  fallbackMonthly: number,
  steps: ReadonlyArray<ContractPriceStepSlice>,
): number {
  if (steps.length === 0) return fallbackMonthly;
  const comp = competenceIso.slice(0, 10);
  let chosen: ContractPriceStepSlice | null = null;
  for (const step of steps) {
    if (step.effectiveFrom <= comp) {
      if (!chosen || step.effectiveFrom > chosen.effectiveFrom) {
        chosen = step;
      }
    }
  }
  return chosen ? chosen.monthlyAmount : fallbackMonthly;
}