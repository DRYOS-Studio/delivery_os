import { describe, expect, it } from "vitest";
import {
  calendarDaysBetween,
  calendarDateInTimeZone,
  compareByDueUrgency,
  dueBadge,
} from "@/lib/tasks/due-badge";

const TODAY = "2026-12-03";

describe("calendarDaysBetween", () => {
  it("conta dias de calendário sem fuso", () => {
    expect(calendarDaysBetween("2026-12-03", "2026-12-03")).toBe(0);
    expect(calendarDaysBetween("2026-12-03", "2026-12-04")).toBe(1);
    expect(calendarDaysBetween("2026-12-03", "2026-12-01")).toBe(-2);
  });

  it("atravessa virada de mês e de ano", () => {
    expect(calendarDaysBetween("2026-11-30", "2026-12-01")).toBe(1);
    expect(calendarDaysBetween("2026-12-31", "2027-01-01")).toBe(1);
    expect(calendarDaysBetween("2027-03-01", "2027-02-28")).toBe(-1);
  });
});

describe("dueBadge", () => {
  it("atrasada: crítica com 'Atrasada há N dias' e data dd/mm", () => {
    expect(dueBadge("2026-11-30", "todo", TODAY)).toEqual({
      tone: "critical",
      label: "Atrasada há 3 dias",
      dateLabel: "30/11",
      daysUntil: -3,
    });
  });

  it("atrasada há 1 dia usa singular", () => {
    expect(dueBadge("2026-12-02", "doing", TODAY).label).toBe(
      "Atrasada há 1 dia",
    );
  });

  it("vence hoje: alerta", () => {
    expect(dueBadge("2026-12-03", "blocked", TODAY)).toEqual({
      tone: "warning",
      label: "Vence hoje",
      dateLabel: "03/12",
      daysUntil: 0,
    });
  });

  it("vence amanhã: alerta", () => {
    const b = dueBadge("2026-12-04", "todo", TODAY);
    expect(b.tone).toBe("warning");
    expect(b.label).toBe("Vence amanhã");
  });

  it("futuro (N>=2): neutro com 'Vence em N dias'", () => {
    expect(dueBadge("2026-12-10", "todo", TODAY)).toEqual({
      tone: "neutral",
      label: "Vence em 7 dias",
      dateLabel: "10/12",
      daysUntil: 7,
    });
  });

  it("sem prazo: discreto", () => {
    expect(dueBadge(null, "todo", TODAY)).toEqual({
      tone: "muted",
      label: "Sem prazo",
      dateLabel: null,
      daysUntil: null,
    });
  });

  it("concluída mostra prazo neutro mesmo vencido", () => {
    const b = dueBadge("2026-11-01", "done", TODAY);
    expect(b.tone).toBe("neutral");
    expect(b.label).toBe("Prazo");
    expect(b.dateLabel).toBe("01/11");
  });

  it("concluída sem prazo continua 'Sem prazo' discreto", () => {
    expect(dueBadge(null, "done", TODAY).tone).toBe("muted");
  });

  it("virada de mês: amanhã é dia 1 do mês seguinte", () => {
    const b = dueBadge("2026-12-01", "todo", "2026-11-30");
    expect(b.label).toBe("Vence amanhã");
    expect(b.dateLabel).toBe("01/12");
  });

  it("virada de mês: atrasada desde o fim do mês anterior", () => {
    expect(dueBadge("2026-10-31", "todo", "2026-11-02").label).toBe(
      "Atrasada há 2 dias",
    );
  });

  it("data inválida cai em 'Sem prazo' (fail-safe, sem alarme falso)", () => {
    expect(dueBadge("2026-02-31", "todo", TODAY).label).toBe("Sem prazo");
  });
});

describe("compareByDueUrgency", () => {
  type T = { id: string; dueDate: string | null; createdAt: string };
  const t = (id: string, dueDate: string | null, createdAt: string): T => ({
    id,
    dueDate,
    createdAt,
  });

  it("prazo mais próximo primeiro, sem prazo por último, desempate created_at mais recente", () => {
    const list = [
      t("sem", null, "2026-11-01T10:00:00Z"),
      t("futuro", "2026-12-20", "2026-11-01T10:00:00Z"),
      t("atrasada", "2026-11-20", "2026-11-01T10:00:00Z"),
      t("hoje-antiga", "2026-12-03", "2026-10-01T10:00:00Z"),
      t("hoje-nova", "2026-12-03", "2026-11-15T10:00:00Z"),
    ];
    expect([...list].sort(compareByDueUrgency).map((x) => x.id)).toEqual([
      "atrasada",
      "hoje-nova",
      "hoje-antiga",
      "futuro",
      "sem",
    ]);
  });
});

describe("calendarDateInTimeZone", () => {
  it("usa o dia de São Paulo, não o UTC do servidor", () => {
    // 02:30 UTC de 04/12 = 23:30 de 03/12 em São Paulo
    expect(
      calendarDateInTimeZone(
        new Date("2026-12-04T02:30:00Z"),
        "America/Sao_Paulo",
      ),
    ).toBe("2026-12-03");
  });
});
