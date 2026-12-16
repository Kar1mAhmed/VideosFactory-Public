// The pure rules of the channel accounts: field checks, an account must name something, how a
// password change is logged, and the activity line never names an email or a username.
import { describe, expect, it } from "vitest";
import {
  accountEmail,
  accountLabel,
  accountPassword,
  accountPhone,
  accountPlatform,
  activityName,
  assertNamesSomething,
  passwordAuditAction,
} from "./channel-accounts.rules";

describe("channel account rules", () => {
  it("reads the platform, other by default", () => {
    expect(accountPlatform("YouTube")).toBe("youtube");
    expect(accountPlatform(undefined)).toBe("other");
    expect(() => accountPlatform("myspace")).toThrow(/platform is one of/);
  });

  it("takes an empty or valid email, lower-cased", () => {
    expect(accountEmail("  Me@Example.COM ")).toBe("me@example.com");
    expect(accountEmail("")).toBe("");
    expect(() => accountEmail("me@")).toThrow(/valid email/);
  });

  it("takes a phone number with digits and the usual signs", () => {
    expect(accountPhone("+20 (100) 123-4567")).toBe("+20 (100) 123-4567");
    expect(accountPhone(undefined)).toBe("");
    expect(() => accountPhone("ask Sara")).toThrow(/phone number/);
  });

  it("keeps a password as typed, and reads empty as none", () => {
    expect(accountPassword(" spaced pass ")).toBe(" spaced pass ");
    expect(accountPassword("")).toBeNull();
    expect(accountPassword(null)).toBeNull();
    expect(() => accountPassword(42)).toThrow(/text/);
    expect(() => accountPassword("x".repeat(501))).toThrow(/at most 500/);
  });

  it("needs a channel, an email or a username", () => {
    expect(() => assertNamesSomething({ channel: "", email: "", username: "" })).toThrow(/channel name, an email or a username/);
    expect(() => assertNamesSomething({ channel: "", email: "", username: "me" })).not.toThrow();
  });

  it("logs a password as set, changed or removed, and nothing when none was there", () => {
    expect(passwordAuditAction(false, "pw")).toBe("set");
    expect(passwordAuditAction(true, "pw")).toBe("changed");
    expect(passwordAuditAction(true, null)).toBe("removed");
    expect(passwordAuditAction(false, null)).toBeNull();
  });

  it("names an account by its channel in the feed, never by its email or username", () => {
    expect(activityName({ platform: "youtube", channel: "Octo" })).toBe("YouTube account “Octo”");
    expect(activityName({ platform: "other", channel: "" })).toBe("account");
    expect(accountLabel({ channel: "", username: "", email: "a@b.co" })).toBe("a@b.co");
  });
});
