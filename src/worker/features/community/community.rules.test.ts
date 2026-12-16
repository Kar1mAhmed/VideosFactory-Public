// The pure rules of the community: what a post may say, the page size and who may delete a post.
import { describe, expect, it } from "vitest";
import { mayDeletePost, postBody, threadLimit } from "./community.rules";

describe("postBody", () => {
  it("trims, and refuses an empty or too long post instead of cutting it", () => {
    expect(postBody("  hello \n")).toBe("hello");
    expect(() => postBody("   ")).toThrow("Write something to post.");
    expect(() => postBody(42)).toThrow("Write something to post.");
    expect(postBody("x".repeat(4000))).toHaveLength(4000);
    expect(() => postBody("x".repeat(4001))).toThrow("this one is 4,001");
  });
});

describe("threadLimit", () => {
  it("is the fallback when not a number, and stays between 1 and 50", () => {
    expect(threadLimit(undefined)).toBe(20);
    expect(threadLimit("5", 10)).toBe(10);
    expect(threadLimit(0)).toBe(1);
    expect(threadLimit(7.6)).toBe(8);
    expect(threadLimit(500)).toBe(50);
  });
});

describe("mayDeletePost", () => {
  const member = { id: "usr_a", role: "member" as const };
  it("lets a person delete their own posts and an admin any", () => {
    expect(mayDeletePost(member, { author_kind: "user", author_id: "usr_a" })).toBe(true);
    expect(mayDeletePost(member, { author_kind: "user", author_id: "usr_b" })).toBe(false);
    expect(mayDeletePost(member, { author_kind: "claude", author_id: "usr_a" })).toBe(false);
    expect(mayDeletePost({ id: "usr_z", role: "admin" }, { author_kind: "claude", author_id: "tok_x" })).toBe(true);
  });
});
