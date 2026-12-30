/** Foca o primeiro botão habilitado dentro de `root`. */
export function focusEnabledButtonIn(root: HTMLElement | null): boolean {
  if (!root?.isConnected) return false;
  const btn = root.querySelector<HTMLButtonElement>("button:not([disabled])");
  if (!btn) return false;
  btn.focus();
  return true;
}

/**
 * Quando o controle some (ex.: tarefa concluída e linha removida), move o foco
 * para um vizinho razoável na mesma lista.
 */
export function focusReasonableListNeighbor(row: HTMLElement | null): boolean {
  if (!row) return false;
  const item =
    row.nextElementSibling instanceof HTMLElement
      ? row.nextElementSibling
      : row.previousElementSibling instanceof HTMLElement
        ? row.previousElementSibling
        : null;
  const target =
    item?.querySelector<HTMLElement>(
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ) ?? row.parentElement?.querySelector<HTMLElement>(
      'a[href], button:not([disabled])',
    );
  if (!target) return false;
  target.focus();
  return true;
}