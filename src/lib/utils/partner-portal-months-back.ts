/** Competência mínima para o histórico do portal (alinhado à spec). */
const PORTAL_HISTORY_EPOCH_YM = "2026-01";

function yearMonthFromCalendarDate(ymd: string): { y: number; m: number } {
  const [ys, ms] = ymd.split("-");
  return { y: Number(ys), m: Number(ms) };
}

import { financeCalendarToday } from "@/lib/utils/calendar-date";

/** Meses para `p_months_back`: desde jan/2026 até o mês atual, mínimo 18. */
export function partnerPortalMonthsBack(todayYmd?: string): number {
  const anchor = todayYmd ?? financeCalendarToday();
  const { y: ty, m: tm } = yearMonthFromCalendarDate(anchor);
  const { y: ey, m: em } = yearMonthFromCalendarDate(`${PORTAL_HISTORY_EPOCH_YM}-01`);
  const months = (ty - ey) * 12 + (tm - em) + 1;
  return Math.max(18, Math.max(1, months));
}