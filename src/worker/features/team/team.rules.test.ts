// The pure rules of the team: what a change does to a role and active flag, and when it takes
// an active admin away.
import { describe, expect, it } from "vitest";
import { nextUserState, removesAnAdmin } from "./team.rules";

describe("nextUserState", () => {
  const member = { role: "member" as const, is_active: 1 };

  it("keeps what is not given or not valid", () => {
    expect(nextUserState(member, { role: undefined, isActive: undefined })).toEqual({ role: "member", isActive: 1 });
    expect(nextUserState(member, { role: "owner", isActive: "no" })).toEqual({ role: "member", isActive: 1 });
  });

  it("takes a valid role and a boolean active flag", () => {
    expect(nextUserState(member, { role: "admin", isActive: false })).toEqual({ role: "admin", isActive: 0 });
    expect(nextUserState({ role: "admin", is_active: 0 }, { role: "member", isActive: true })).toEqual({ role: "member", isActive: 1 });
  });
});

describe("removesAnAdmin", () => {
  const admin = { role: "admin" as const, is_active: 1 };

  it("is true when an active admin is demoted or deactivated", () => {
    expect(removesAnAdmin(admin, { role: "member", isActive: 1 })).toBe(true);
    expect(removesAnAdmin(admin, { role: "admin", isActive: 0 })).toBe(true);
  });

  it("is false when the admin stays, or the person was not an active admin", () => {
    expect(removesAnAdmin(admin, { role: "admin", isActive: 1 })).toBe(false);
    expect(removesAnAdmin({ role: "admin", is_active: 0 }, { role: "member", isActive: 0 })).toBe(false);
    expect(removesAnAdmin({ role: "member", is_active: 1 }, { role: "member", isActive: 0 })).toBe(false);
  });
});
