import { describe, expect, it } from "vitest";
import {
  clientWebProfileBodySchema,
  clientWebProfileCreateSchema,
} from "@/lib/validators/client-web-profile";

describe("clientWebProfileCreateSchema", () => {
  it("allows multiple profiles of the same kind", () => {
    const a = clientWebProfileCreateSchema.safeParse({
      client_id: "11111111-1111-4111-8111-111111111111",
      kind: "instagram",
      url: "@one",
    });
    const b = clientWebProfileCreateSchema.safeParse({
      client_id: "11111111-1111-4111-8111-111111111111",
      kind: "instagram",
      url: "@two",
      label: "Secundário",
    });
    expect(a.success).toBe(true);
    expect(b.success).toBe(true);
  });

  it("rejects empty url", () => {
    const parsed = clientWebProfileBodySchema.safeParse({
      kind: "website",
      url: "   ",
    });
    expect(parsed.success).toBe(false);
  });
});