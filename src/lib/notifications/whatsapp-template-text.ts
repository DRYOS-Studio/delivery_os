/** Limite seguro do parâmetro {{3}} do resumo (Meta rejeita textos longos/quebrados). */
export const OVERDUE_SUMMARY_LIST_MAX_LENGTH = 900;

const FOUR_PLUS_SPACES = / {4,}/g;

/**
 * Remove newlines/tabs e colapsa 4+ espaços (exigência Meta em parâmetros de template).
 */
export function sanitizeWhatsAppTemplateParam(value: string): string {
  return value
    .replace(/[\r\n\t]+/g, " ")
    .replace(FOUR_PLUS_SPACES, " ")
    .trim();
}

export type OverdueSummaryListItem = {
  clientOrOperationLabel: string;
  title: string;
  dueDateLabel: string;
};

export function formatOverdueSummaryListItem(item: OverdueSummaryListItem): string {
  const label = sanitizeWhatsAppTemplateParam(item.clientOrOperationLabel);
  const title = sanitizeWhatsAppTemplateParam(item.title);
  const due = sanitizeWhatsAppTemplateParam(item.dueDateLabel);
  return `${label}: ${title} (${due})`;
}

export type BuildOverdueSummaryListResult = {
  line: string;
  includedCount: number;
  omittedCount: number;
};

/**
 * Monta lista `A: título (data) | B: ...` com truncamento `e mais N...`.
 */
export function buildOverdueTasksSummaryList(
  items: OverdueSummaryListItem[],
  maxLength: number = OVERDUE_SUMMARY_LIST_MAX_LENGTH,
): BuildOverdueSummaryListResult {
  if (items.length === 0) {
    return { line: "", includedCount: 0, omittedCount: 0 };
  }

  const separator = " | ";
  const parts: string[] = [];
  let length = 0;
  let included = 0;

  for (const item of items) {
    const segment = formatOverdueSummaryListItem(item);
    const add = included === 0 ? segment.length : separator.length + segment.length;
    if (length + add > maxLength) break;
    if (included > 0) length += separator.length;
    length += segment.length;
    parts.push(segment);
    included += 1;
  }

  const omitted = items.length - included;
  if (omitted > 0) {
    const suffix = `e mais ${omitted}...`;
    const suffixWithSep = ` | ${suffix}`;
    let line = parts.join(separator);
    if (line.length + suffixWithSep.length > maxLength) {
      while (parts.length > 1 && line.length + suffixWithSep.length > maxLength) {
        parts.pop();
        included -= 1;
        line = parts.join(separator);
      }
      const finalOmitted = items.length - included;
      line =
        parts.length > 0
          ? `${parts.join(separator)} | e mais ${finalOmitted}...`
          : suffix;
      return {
        line: sanitizeWhatsAppTemplateParam(line),
        includedCount: included,
        omittedCount: finalOmitted,
      };
    }
    line = `${line}${suffixWithSep}`;
    return {
      line: sanitizeWhatsAppTemplateParam(line),
      includedCount: included,
      omittedCount: omitted,
    };
  }

  return {
    line: sanitizeWhatsAppTemplateParam(parts.join(separator)),
    includedCount: included,
    omittedCount: 0,
  };
}

/** Regra de template para cobrança de atrasadas por pessoa (não cobrança manual de 1 tarefa). */
export function overdueBatchTemplateChoice(
  overdueTaskCount: number,
): "deliveryos_cobranca_tarefa" | "deliveryos_resumo_tarefas_atrasadas" | null {
  if (overdueTaskCount <= 0) return null;
  if (overdueTaskCount === 1) return "deliveryos_cobranca_tarefa";
  return "deliveryos_resumo_tarefas_atrasadas";
}