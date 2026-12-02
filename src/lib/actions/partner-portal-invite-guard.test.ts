import { describe, expect, it } from "vitest";
import {
  evaluatePartnerPortalInvite,
  PARTNER_INVITE_ALREADY_LINKED_MESSAGE,
  PARTNER_INVITE_INTERNAL_USER_MESSAGE,
} from "@/lib/actions/partner-portal-invite-guard";

const partnerA = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const partnerB = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";

describe("evaluatePartnerPortalInvite", () => {
  it("recusa admin sem limpar operation_members", () => {
    const r = evaluatePartnerPortalInvite({
      existingRole: "admin",
      userLinkedPartnerId: null,
      targetPartnerId: partnerA,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toBe(PARTNER_INVITE_INTERNAL_USER_MESSAGE);
      expect(r.code).toBe("state_conflict");
    }
  });

  it("recusa member", () => {
    const r = evaluatePartnerPortalInvite({
      existingRole: "member",
      userLinkedPartnerId: null,
      targetPartnerId: partnerA,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe(PARTNER_INVITE_INTERNAL_USER_MESSAGE);
  });

  it("permite parceiro já vinculado ao mesmo indicador", () => {
    const r = evaluatePartnerPortalInvite({
      existingRole: "partner",
      userLinkedPartnerId: partnerA,
      targetPartnerId: partnerA,
    });
    expect(r).toEqual({ ok: true, clearOperationMembers: true });
  });

  it("permite parceiro sem linha em referral_partners ainda", () => {
    const r = evaluatePartnerPortalInvite({
      existingRole: "partner",
      userLinkedPartnerId: null,
      targetPartnerId: partnerA,
    });
    expect(r).toEqual({ ok: true, clearOperationMembers: true });
  });

  it("recusa parceiro vinculado a outro indicador", () => {
    const r = evaluatePartnerPortalInvite({
      existingRole: "partner",
      userLinkedPartnerId: partnerB,
      targetPartnerId: partnerA,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toBe(PARTNER_INVITE_ALREADY_LINKED_MESSAGE);
    }
  });

  it("permite usuário sem profile e limpa operation_members", () => {
    const r = evaluatePartnerPortalInvite({
      existingRole: null,
      userLinkedPartnerId: null,
      targetPartnerId: partnerA,
    });
    expect(r).toEqual({ ok: true, clearOperationMembers: true });
  });
});