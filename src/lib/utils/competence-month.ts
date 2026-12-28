/** YYYY-MM → ISO do 1º dia do mês (competência). */
export function competenceMonthFromYm(ym: string): string {
  const [y, m] = ym.split("-");
  return `${y}-${m}-01`;
}

/** ISO date → YYYY-MM da competência. */
export function competenceYmFromDate(isoDate: string): string {
  return isoDate.slice(0, 7);
}

/** Mês anterior (YYYY-MM) a partir de YYYY-MM. */
export function previousCompetenceYm(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  let year = y ?? 2000;
  let month = (m ?? 1) - 1;
  if (month < 1) {
    month = 12;
    year -= 1;
  }
  return `${year}-${String(month).padStart(2, "0")}`;
}

/** Vencimento DAS: dia 20 do mês YYYY-MM. */
export function dasDueDateForPaymentMonth(paymentYm: string): string {
  const [y, m] = paymentYm.split("-");
  return `${y}-${m}-20`;
}

/** Competência do DAS pago no mês de pagamento (mês anterior). */
export function dasCompetenceForPaymentMonth(paymentYm: string): string {
  return previousCompetenceYm(paymentYm);
}