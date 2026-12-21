import { vi } from "vitest";
import { defaultTaskStatusCatalog } from "@/lib/tasks/task-status-catalog";

vi.mock("@/lib/db/queries/task-statuses", () => ({
  getTaskStatusCatalog: vi.fn(async () => defaultTaskStatusCatalog()),
  listTaskStatusCatalogForAdmin: vi.fn(async () => defaultTaskStatusCatalog()),
}));