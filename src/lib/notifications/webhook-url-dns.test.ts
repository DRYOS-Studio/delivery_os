import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const lookup = vi.hoisted(() => vi.fn());
vi.mock("node:dns/promises", () => ({ lookup, default: { lookup } }));

import {
  DNS_LOOKUP_TIMEOUT_MS,
  validateWebhookDestinationUrl,
} from "./webhook-url-dns";

const URL_OK = "https://hook.example.com/x";

describe("validateWebhookDestinationUrl", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("desiste do DNS que não responde", async () => {
    lookup.mockReturnValue(new Promise(() => {}));
    const settled = vi.fn();
    void validateWebhookDestinationUrl(URL_OK).then(settled);
    await vi.advanceTimersByTimeAsync(DNS_LOOKUP_TIMEOUT_MS);
    expect(settled).toHaveBeenCalledWith("dns_failed");
  });

  it("mantém o veredito do DNS e não deixa timer pendente", async () => {
    lookup.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
    expect(await validateWebhookDestinationUrl(URL_OK)).toBeNull();
    lookup.mockResolvedValue([{ address: "10.0.0.1", family: 4 }]);
    expect(await validateWebhookDestinationUrl(URL_OK)).toBe("dns_private");
    expect(vi.getTimerCount()).toBe(0);
  });
});
