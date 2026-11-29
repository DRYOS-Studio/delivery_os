import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireAdmin = vi.fn();
const mockProfilesSelect = vi.fn();
const mockReferralPartnersSelect = vi.fn();
const mockReferralPartnersUpdate = vi.fn();
const mockProfilesUpsert = vi.fn();
const mockOperationMembersDelete = vi.fn();
const mockListUsers = vi.fn();

vi.mock("@/lib/auth/server", () => ({
  requireAdminAction: () => mockRequireAdmin(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/db/service-role", () => ({
  createServiceRole: () => ({
    auth: {
      admin: {
        listUsers: mockListUsers,
        inviteUserByEmail: vi.fn(),
      },
    },
    from: (table: string) => {
      if (table === "referral_partners") {
        return {
          select: () => ({
            eq: () => ({
              is: () => ({
                maybeSingle: mockReferralPartnersSelect,
              }),
            }),
            update: () => ({
              eq: mockReferralPartnersUpdate,
            }),
          }),
        };
      }
      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: mockProfilesSelect,
            }),
          }),
          upsert: mockProfilesUpsert,
        };
      }
      if (table === "operation_members") {
        return {
          delete: () => ({
            eq: mockOperationMembersDelete,
          }),
        };
      }
      return {};
    },
  }),
}));

import { invitePartnerPortalUserAction } from "@/lib/actions/referral-partners";
import { PARTNER_INVITE_INTERNAL_USER_MESSAGE } from "@/lib/actions/partner-portal-invite-guard";

describe("invitePartnerPortalUserAction", () => {
  const adminId = "11111111-1111-1111-1111-111111111111";
  const targetUserId = "22222222-2222-2222-2222-222222222222";
  const partnerId = "aaaaaaaa-aaaa-4111-8111-aaaaaaaaaaaa";

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAdmin.mockResolvedValue({
      ok: true,
      data: { user: { id: adminId }, profile: { role: "admin" } },
    });
    mockListUsers.mockResolvedValue({
      data: { users: [{ id: targetUserId, email: "rafael@dryos.studio" }] },
      error: null,
    });
    mockReferralPartnersSelect
      .mockResolvedValueOnce({
        data: { id: partnerId, profile_id: null, name: "Parceiro X" },
        error: null,
      })
      .mockResolvedValueOnce({ data: null, error: null });
    mockProfilesSelect.mockResolvedValue({
      data: { role: "admin" },
      error: null,
    });
    mockProfilesUpsert.mockResolvedValue({ error: null });
    mockReferralPartnersUpdate.mockResolvedValue({ error: null });
    mockOperationMembersDelete.mockResolvedValue({ error: null });
  });

  it("não altera dados quando e-mail pertence a admin interno", async () => {
    const fd = new FormData();
    fd.set("partner_id", partnerId);
    fd.set("email", "rafael@dryos.studio");
    fd.set("name", "Rafael");

    const r = await invitePartnerPortalUserAction(fd);

    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toBe(PARTNER_INVITE_INTERNAL_USER_MESSAGE);
      expect(r.code).toBe("state_conflict");
    }
    expect(mockProfilesUpsert).not.toHaveBeenCalled();
    expect(mockReferralPartnersUpdate).not.toHaveBeenCalled();
    expect(mockOperationMembersDelete).not.toHaveBeenCalled();
  });
});