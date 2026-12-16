// Pure rules of profile photos: who may change one, what is taken, the link to it.
import { describe, expect, it } from "vitest";
import { avatarUrl, checkAvatar, mayChangeAvatar } from "./avatars.rules";

describe("mayChangeAvatar", () => {
  it("lets a person change their own photo and an admin change anyone's", () => {
    expect(mayChangeAvatar({ id: "usr_a", role: "member" }, "usr_a")).toBe(true);
    expect(mayChangeAvatar({ id: "usr_a", role: "admin" }, "usr_b")).toBe(true);
  });
  it("refuses a member changing someone else's", () => {
    expect(mayChangeAvatar({ id: "usr_a", role: "member" }, "usr_b")).toBe(false);
  });
});

describe("checkAvatar", () => {
  it("takes PNG, JPEG, WebP and GIF, and stores image/jpg as image/jpeg", () => {
    expect(checkAvatar("image/png", 10)).toEqual({ contentType: "image/png", ext: "png" });
    expect(checkAvatar("IMAGE/JPG; charset=binary", 10)).toEqual({ contentType: "image/jpeg", ext: "jpg" });
    expect(checkAvatar("image/webp", 10).ext).toBe("webp");
    expect(checkAvatar("image/gif", 10).ext).toBe("gif");
  });
  it("refuses SVG and other types, an empty file and one over 2 MB, in that order", () => {
    expect(() => checkAvatar("image/svg+xml", 10)).toThrow("Upload a JPG, PNG, WebP or GIF picture.");
    expect(() => checkAvatar("text/plain", 0)).toThrow("Upload a JPG, PNG, WebP or GIF picture.");
    expect(() => checkAvatar("image/png", 0)).toThrow("That file is empty.");
    expect(() => checkAvatar("image/png", 2 * 1024 * 1024 + 1)).toThrow(/^That picture is 2\.0 MB; the limit is 2 MB\./);
  });
});

describe("avatarUrl", () => {
  it("is null without a photo", () => {
    expect(avatarUrl("usr_a", null)).toBeNull();
    expect(avatarUrl("usr_a", undefined)).toBeNull();
  });
  it("points at the person's photo with a version from the stored file's hash", () => {
    expect(avatarUrl("usr_a", "avatars/usr_a/0123456789abcdef.png")).toBe("/api/users/usr_a/avatar?v=0123456789ab");
  });
});
