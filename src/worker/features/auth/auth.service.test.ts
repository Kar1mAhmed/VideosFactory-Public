// The pure rules of auth: password shape and hashing, the theme value and the login throttle.
import { describe, expect, it } from "vitest";
import { checkPassword, hashPassword, isLocked, nextAttempts, parseTheme, verifyPassword } from "./auth.service";

describe("checkPassword", () => {
  it("takes a password of 10 to 200 characters as it is", () => {
    expect(checkPassword("0123456789")).toBe("0123456789");
    expect(checkPassword("x".repeat(200))).toBe("x".repeat(200));
  });

  it.each([["short"], [""], [12345678901], [undefined]])("refuses %j as too short", (v) => {
    expect(() => checkPassword(v)).toThrow("Use a password of at least 10 characters.");
  });

  it("refuses one over 200 characters", () => {
    expect(() => checkPassword("x".repeat(201))).toThrow("That password is too long.");
  });
});

describe("password hashing", () => {
  it("verifies the right password and refuses a wrong one or a broken hash", async () => {
    const stored = await hashPassword("correct-horse-battery");
    expect(stored).toMatch(/^pbkdf2-sha256\$100000\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/);
    expect(await verifyPassword("correct-horse-battery", stored)).toBe(true);
    expect(await verifyPassword("wrong-horse-battery", stored)).toBe(false);
    expect(await verifyPassword("correct-horse-battery", null)).toBe(false);
    expect(await verifyPassword("correct-horse-battery", "md5$1$a$b")).toBe(false);
  });

  it("salts every hash", async () => {
    expect(await hashPassword("same-password-twice")).not.toBe(await hashPassword("same-password-twice"));
  });
});

describe("parseTheme", () => {
  it.each(["light", "dark", "system"])("takes %s", (t) => expect(parseTheme(t)).toBe(t));

  it.each([["blue"], ["Dark"], [""], [null], [1]])("refuses %j", (v) => {
    expect(() => parseTheme(v)).toThrow("Pick a theme: light, dark or system.");
  });
});

describe("login throttle", () => {
  const start = "2026-12-11T10:00:00.000Z";
  const at = (minutes: number) => Date.parse(start) + minutes * 60_000;

  it("locks an address after 8 failures within 15 minutes, and not before", () => {
    expect(isLocked(null, at(0))).toBe(false);
    expect(isLocked({ failures: 7, window_start: start }, at(1))).toBe(false);
    expect(isLocked({ failures: 8, window_start: start }, at(14))).toBe(true);
    expect(isLocked({ failures: 8, window_start: start }, at(15))).toBe(false);
  });

  it("counts failures within the window and starts a new window after it", () => {
    expect(nextAttempts(null, start)).toEqual({ failures: 1, window_start: start });
    expect(nextAttempts({ failures: 3, window_start: start }, new Date(at(10)).toISOString())).toEqual({ failures: 4, window_start: start });
    const later = new Date(at(15)).toISOString();
    expect(nextAttempts({ failures: 8, window_start: start }, later)).toEqual({ failures: 1, window_start: later });
  });
});
