import { describe, expect, it } from "vitest";
import { sanitizeOAuthReturnPath } from "@/lib/google-calendar/safe-return-path";

describe("sanitizeOAuthReturnPath", () => {
  it("aceita caminho relativo normal", () => {
    expect(sanitizeOAuthReturnPath("/profile")).toBe("/profile");
    expect(sanitizeOAuthReturnPath("/operations/abc/meetings/new")).toBe(
      "/operations/abc/meetings/new",
    );
  });

  it("rejeita //evil.com e /\\", () => {
    expect(sanitizeOAuthReturnPath("//evil.com")).toBe("/profile");
    expect(sanitizeOAuthReturnPath("/\\evil.com")).toBe("/profile");
    expect(sanitizeOAuthReturnPath("https://evil.com")).toBe("/profile");
  });

  it("usa fallback quando vazio", () => {
    expect(sanitizeOAuthReturnPath(null)).toBe("/profile");
    expect(sanitizeOAuthReturnPath("  ")).toBe("/profile");
  });
});