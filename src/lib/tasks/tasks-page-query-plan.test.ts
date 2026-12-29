import { describe, expect, it } from "vitest";
import {
  TASKS_PAGE_QUERY_PLAN_AFTER,
  TASKS_PAGE_QUERY_PLAN_BEFORE,
} from "@/lib/tasks/tasks-page-query-plan";

describe("tasks-page-query-plan", () => {
  it("registra melhoria de ondas e consultas (C2 /tasks)", () => {
    expect(TASKS_PAGE_QUERY_PLAN_AFTER.waves).toBeLessThan(
      TASKS_PAGE_QUERY_PLAN_BEFORE.waves,
    );
    expect(TASKS_PAGE_QUERY_PLAN_AFTER.supabaseRoundTrips).toBeLessThan(
      TASKS_PAGE_QUERY_PLAN_BEFORE.supabaseRoundTrips,
    );
    expect(TASKS_PAGE_QUERY_PLAN_BEFORE.waves).toBe(8);
    expect(TASKS_PAGE_QUERY_PLAN_AFTER.waves).toBe(5);
    expect(TASKS_PAGE_QUERY_PLAN_BEFORE.supabaseRoundTrips).toBe(10);
    expect(TASKS_PAGE_QUERY_PLAN_AFTER.supabaseRoundTrips).toBe(7);
  });
});