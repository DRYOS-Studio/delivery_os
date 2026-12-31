import { afterEach, describe, expect, it } from "vitest";
import {
  getSiteOriginFromEnv,
  resolveSiteOrigin,
} from "@/lib/utils/site-origin";

describe("resolveSiteOrigin", () => {
  const env = process.env;

  afterEach(() => {
    process.env = { ...env };
  });

  it("prefers NEXT_PUBLIC_SITE_URL", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://site.exemplo.com/";
    process.env.NEXT_PUBLIC_APP_URL = "https://app.exemplo.com";
    expect(resolveSiteOrigin("preview.exemplo.com")).toBe(
      "https://site.exemplo.com",
    );
  });

  it("uses NEXT_PUBLIC_APP_URL before request host", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    process.env.NEXT_PUBLIC_APP_URL = "https://app.exemplo.com";
    expect(resolveSiteOrigin("preview.exemplo.com")).toBe(
      "https://app.exemplo.com",
    );
  });

  it("falls back to request host when env vars unset", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.NEXT_PUBLIC_APP_URL;
    expect(resolveSiteOrigin("preview.exemplo.com")).toBe(
      "https://preview.exemplo.com",
    );
  });

  it("falls back to localhost without env or request", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.NEXT_PUBLIC_APP_URL;
    expect(getSiteOriginFromEnv()).toBe("http://localhost:3000");
  });
});
