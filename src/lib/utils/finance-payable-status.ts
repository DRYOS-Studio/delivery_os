import { calendarDateLocalToday } from "@/lib/utils/calendar-date";

export type PayableUiStatus = "prevista" | "a_pagar" | "atrasada" | "paga";

export function payableUiStatus(
  dueDate: string,
  paidAt: string | null,
  asOf: string = calendarDateLocalToday(),
): PayableUiStatus {
  if (paidAt) return "paga";
  if (dueDate < asOf) return "atrasada";
  return "a_pagar";
}

export function payableStatusLabel(s: PayableUiStatus): string {
  switch (s) {
    case "prevista":
      return "Prevista";
    case "a_pagar":
      return "A pagar";
    case "atrasada":
      return "Atrasada";
    case "paga":
      return "Paga";
    default: {
      const _exhaustive: never = s;
      return _exhaustive;
    }
  }
}