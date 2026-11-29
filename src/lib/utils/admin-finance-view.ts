/** Visão padrão: mês corrente (por vencimento) + todas em atraso. */
export function matchesDefaultFinanceMonthView(
  dueDate: string,
  isOverdue: boolean,
  monthStart: string,
  monthEnd: string,
): boolean {
  if (isOverdue) return true;
  return dueDate >= monthStart && dueDate <= monthEnd;
}