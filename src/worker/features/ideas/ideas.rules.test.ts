// Pure logic of the ideas board: who may move an idea between statuses, and what a link is.
import { describe, expect, it } from "vitest";
import { dimension, ideaLink, ideaRef, matchesQuery, nextIdeaState, statusEventText, storedStatus, tagsOf, type IdeaState } from "./ideas.rules";

describe("storedStatus", () => {
  const row = { status: "in_progress" as const, assignee_id: "usr_daz", claimed_at: "T0", result: "old", drop_reason: "why" };
  const none = { result: "", reason: "" };
  it("keeps the claim time for the same person, and starts it for a take-over", () => {
    expect(storedStatus(row, { status: "in_progress", assigneeId: "usr_daz" }, "claim", none, "T1").claimedAt).toBe("T0");
    expect(storedStatus(row, { status: "in_progress", assigneeId: "usr_admin" }, "claim", none, "T1").claimedAt).toBe("T1");
  });
  it("closes a done idea with its result, and clears result and reason on reopen", () => {
    expect(storedStatus(row, { status: "done", assigneeId: "usr_daz" }, "done", { result: "style x", reason: "" }, "T1")).toEqual({
      claimedAt: "T0",
      result: "style x",
      dropReason: "why",
      closedAt: "T1",
    });
    expect(storedStatus(row, { status: "open", assigneeId: null }, "reopen", none, "T1")).toEqual({
      claimedAt: null,
      result: "",
      dropReason: "",
      closedAt: null,
    });
  });
  it("records the reason of a drop", () => {
    expect(storedStatus(row, { status: "dropped", assigneeId: null }, "drop", { result: "", reason: "dupe" }, "T1")).toMatchObject({
      dropReason: "dupe",
      closedAt: "T1",
    });
  });
});

describe("statusEventText", () => {
  it("says what happened", () => {
    expect(statusEventText("claim", true, { result: "", reason: "" })).toBe("took it over");
    expect(statusEventText("claim", false, { result: "", reason: "" })).toBe("started working on it");
    expect(statusEventText("done", false, { result: "a style", reason: "" })).toBe("marked it done: a style");
    expect(statusEventText("drop", false, { result: "", reason: "dupe" })).toBe("dropped it: dupe");
  });
});

describe("small readers", () => {
  it("reads tags, picture sizes and search words", () => {
    expect(tagsOf(["3D", "3d", " Horror ", "", 5])).toEqual(["3d", "horror"]);
    expect(tagsOf("x")).toEqual([]);
    expect([dimension(1080.4), dimension(0), dimension(50_000), dimension("1")]).toEqual([1080, null, null, null]);
    const idea = { title: "Clay money", description: "", tags: ["3d"], url: "https://x.com/a", result: "" };
    expect(matchesQuery(idea, "clay 3D")).toBe(true);
    expect(matchesQuery(idea, "clay horror")).toBe(false);
    expect(matchesQuery(idea, undefined)).toBe(true);
  });
});

const daz = { id: "usr_daz", admin: false };
const karim = { id: "usr_karim", admin: false };
const admin = { id: "usr_admin", admin: true };
const open: IdeaState = { status: "open", assigneeId: null };
const dazHasIt: IdeaState = { status: "in_progress", assigneeId: "usr_daz" };

describe("nextIdeaState", () => {
  it("lets anyone claim an open idea", () => {
    expect(nextIdeaState(open, "claim", daz)).toEqual({ status: "in_progress", assigneeId: "usr_daz" });
  });
  it("is a no-op when the same person claims again", () => {
    expect(nextIdeaState(dazHasIt, "claim", daz)).toEqual(dazHasIt);
  });
  it("refuses a claim on someone else's idea, unless an admin takes it over", () => {
    expect(() => nextIdeaState(dazHasIt, "claim", karim)).toThrow(/already working/);
    expect(() => nextIdeaState(dazHasIt, "claim", admin)).toThrow(/already working/);
    expect(nextIdeaState(dazHasIt, "claim", admin, { takeOver: true })).toEqual({ status: "in_progress", assigneeId: "usr_admin" });
    expect(() => nextIdeaState(dazHasIt, "claim", karim, { takeOver: true })).toThrow(/admin/);
  });
  it("refuses to claim a done or dropped idea", () => {
    expect(() => nextIdeaState({ status: "done", assigneeId: "usr_daz" }, "claim", karim)).toThrow(/reopen/i);
    expect(() => nextIdeaState({ status: "dropped", assigneeId: null }, "claim", karim)).toThrow(/reopen/i);
  });
  it("lets only the person who has it, or an admin, release it", () => {
    expect(nextIdeaState(dazHasIt, "release", daz)).toEqual(open);
    expect(nextIdeaState(dazHasIt, "release", admin)).toEqual(open);
    expect(() => nextIdeaState(dazHasIt, "release", karim)).toThrow(/Only/);
    expect(() => nextIdeaState(open, "release", daz)).toThrow(/nobody/);
  });
  it("marks done by the person who has it, or by anyone when nobody has it", () => {
    expect(nextIdeaState(dazHasIt, "done", daz)).toEqual({ status: "done", assigneeId: "usr_daz" });
    expect(nextIdeaState(open, "done", karim)).toEqual({ status: "done", assigneeId: "usr_karim" });
    expect(() => nextIdeaState(dazHasIt, "done", karim)).toThrow(/Only/);
    expect(nextIdeaState(dazHasIt, "done", admin)).toEqual({ status: "done", assigneeId: "usr_daz" });
  });
  it("needs a reason to drop, and protects someone else's work", () => {
    expect(() => nextIdeaState(open, "drop", daz)).toThrow(/reason/);
    expect(nextIdeaState(open, "drop", daz, { reason: "Too close to an existing style" })).toEqual({ status: "dropped", assigneeId: null });
    expect(() => nextIdeaState(dazHasIt, "drop", karim, { reason: "x" })).toThrow(/Only/);
    expect(nextIdeaState(dazHasIt, "drop", daz, { reason: "x" })).toEqual({ status: "dropped", assigneeId: null });
  });
  it("reopens a done or dropped idea for anyone", () => {
    expect(nextIdeaState({ status: "done", assigneeId: "usr_daz" }, "reopen", karim)).toEqual(open);
    expect(nextIdeaState({ status: "dropped", assigneeId: null }, "reopen", karim)).toEqual(open);
    expect(() => nextIdeaState(open, "reopen", karim)).toThrow(/already/);
  });
});

describe("ideaLink", () => {
  it("knows the platform and the YouTube video id", () => {
    expect(ideaLink("https://www.youtube.com/shorts/aYx5gckdcOU")).toEqual({
      url: "https://www.youtube.com/shorts/aYx5gckdcOU",
      platform: "youtube",
      youtubeId: "aYx5gckdcOU",
    });
    expect(ideaLink("https://youtu.be/dQw4w9WgXcQ?t=3").youtubeId).toBe("dQw4w9WgXcQ");
    expect(ideaLink("https://m.youtube.com/watch?v=dQw4w9WgXcQ&list=x").youtubeId).toBe("dQw4w9WgXcQ");
    expect(ideaLink("https://www.instagram.com/reel/C1abc/").platform).toBe("instagram");
    expect(ideaLink("https://vm.tiktok.com/ZM123/").platform).toBe("tiktok");
    expect(ideaLink("https://www.facebook.com/reel/123").platform).toBe("facebook");
    expect(ideaLink("https://x.com/a/status/1").platform).toBe("x");
    expect(ideaLink("https://example.com/a").platform).toBe("web");
  });
  it("accepts no link, and refuses what is not a web link", () => {
    expect(ideaLink("")).toEqual({ url: "", platform: "", youtubeId: null });
    expect(() => ideaLink("javascript:alert(1)")).toThrow(/link/);
    expect(() => ideaLink("not a url")).toThrow(/link/);
  });
});

describe("ideaRef", () => {
  it("reads #12, 12, idea 12 and an id", () => {
    expect(ideaRef("#12")).toEqual({ number: 12 });
    expect(ideaRef("12")).toEqual({ number: 12 });
    expect(ideaRef("idea 12")).toEqual({ number: 12 });
    expect(ideaRef(12)).toEqual({ number: 12 });
    expect(ideaRef("ida_abc123")).toEqual({ id: "ida_abc123" });
    expect(() => ideaRef("")).toThrow(/Which idea/);
  });
});
