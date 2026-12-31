import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GoogleCalendarApiClient } from "@/lib/google-calendar/api-client";
import { GOOGLE_API_TIMEOUT_MS } from "@/lib/google-calendar/config";
import {
  exchangeGoogleAuthCode,
  refreshGoogleAccessToken,
  revokeGoogleOAuthToken,
} from "@/lib/google-calendar/oauth";

describe("timeout nas chamadas ao Google", () => {
  beforeEach(() => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "secret");
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it.each([
    ["calendário", () => new GoogleCalendarApiClient("t", "primary").listCalendars()],
    ["troca de código", () => exchangeGoogleAuthCode("c")],
    ["refresh", () => refreshGoogleAccessToken("r")],
    ["revoke", () => revokeGoogleOAuthToken("t")],
  ])("%s aborta quando o Google não responde", async (_name, run) => {
    const realTimeout = AbortSignal.timeout.bind(AbortSignal);
    const spy = vi
      .spyOn(AbortSignal, "timeout")
      .mockImplementation(() => realTimeout(5));
    vi.stubGlobal(
      "fetch",
      (_url: unknown, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );
    await expect(run()).rejects.toMatchObject({ name: "TimeoutError" });
    expect(spy).toHaveBeenCalledWith(GOOGLE_API_TIMEOUT_MS);
  }, 1000);
});
