import { describe, expect, it } from "vitest";
import {
  e164ToZernioParticipantId,
  normalizePhoneToE164,
} from "@/lib/utils/phone";

describe("normalizePhoneToE164", () => {
  it("normalizes BR mobile without DDI", () => {
    expect(normalizePhoneToE164("21996336402")).toBe("+5521996336402");
    expect(normalizePhoneToE164("(21) 99633-6402")).toBe("+5521996336402");
  });

  it("keeps explicit +55", () => {
    expect(normalizePhoneToE164("+55 21 99633-6402")).toBe("+5521996336402");
  });

  it("returns null for empty or junk", () => {
    expect(normalizePhoneToE164("")).toBeNull();
    expect(normalizePhoneToE164("123")).toBeNull();
  });
});

describe("e164ToZernioParticipantId", () => {
  it("strips plus for Zernio participantId", () => {
    expect(e164ToZernioParticipantId("+5521996336402")).toBe("5521996336402");
  });
});