import { describe, expect, it } from "vitest";
import {
  greetingForHour,
  homeGreetingLine,
  homeTodayYmd,
  hourInTimeZone,
} from "@/lib/home/home-greeting";
import { TASKS_TIME_ZONE } from "@/lib/tasks/due-badge";

describe("homeGreeting timezone America/Sao_Paulo", () => {
  it("às 22h de Brasília (01h UTC do dia seguinte) ainda é boa noite no dia anterior em SP", () => {
    // 2026-06-15 01:00:00 UTC = 2026-06-14 22:00 em São Paulo
    const now = new Date("2026-06-15T01:00:00.000Z");
    expect(hourInTimeZone(now, TASKS_TIME_ZONE)).toBe(22);
    expect(homeTodayYmd(now)).toBe("2026-06-14");
    expect(homeGreetingLine("Ana", now)).toBe("Boa noite, Ana.");
  });

  it("greetingForHour respeita faixas do dia", () => {
    expect(greetingForHour(8, "Rafael")).toBe("Bom dia, Rafael.");
    expect(greetingForHour(14, "Rafael")).toBe("Boa tarde, Rafael.");
    expect(greetingForHour(20, "Rafael")).toBe("Boa noite, Rafael.");
  });
});