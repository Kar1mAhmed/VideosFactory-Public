// The start guide's steps: what counts as done, which step is next, and the steps that wait while
// Claude is off for a creator.
import { describe, expect, it } from "vitest";
import { guideProgress, stepFromUrl, type GuideFacts } from "./guide-steps";

const EMPTY: GuideFacts = {
  claudeAccess: true,
  tokens: 0,
  ownStyles: 0,
  project: null,
  setup: null,
  channels: 0,
  videos: 0,
  approved: 0,
  sent: 0,
};

const states = (f: GuideFacts) => Object.fromEntries(guideProgress(f).steps.map((s) => [s.id, s.state]));

describe("guideProgress", () => {
  it("starts a new account at Connect Claude, with nothing done", () => {
    const p = guideProgress(EMPTY);
    expect(p.current).toBe("claude");
    expect(p.done).toBe(0);
    expect(p.total).toBe(8);
    expect(p.finished).toBe(false);
    expect(states(EMPTY)).toMatchObject({ claude: "current", style: "todo", publish: "todo" });
  });

  it("ticks each step off from what the person has", () => {
    const f: GuideFacts = { ...EMPTY, tokens: 1, project: { styleId: "sty_1" }, setup: { done: 3, total: 9 } };
    expect(states(f)).toMatchObject({ claude: "done", style: "done", project: "done", setup: "current", channels: "todo" });
    expect(guideProgress(f).done).toBe(3);
  });

  it("counts a style the person made even before any project", () => {
    expect(states({ ...EMPTY, ownStyles: 1 }).style).toBe("done");
  });

  it("treats a project as set up only when every part is filled", () => {
    expect(states({ ...EMPTY, project: { styleId: null }, setup: { done: 8, total: 9 } }).setup).not.toBe("done");
    expect(states({ ...EMPTY, project: { styleId: null }, setup: { done: 9, total: 9 } }).setup).toBe("done");
  });

  it("lets steps be done out of order and keeps the first open one as next", () => {
    const f: GuideFacts = { ...EMPTY, tokens: 1, channels: 2, videos: 1 };
    const p = guideProgress(f);
    expect(p.current).toBe("style");
    expect(states(f)).toMatchObject({ channels: "done", video: "done", review: "todo" });
  });

  it("holds the Claude steps while Claude is off, and moves on to what can be done", () => {
    const f: GuideFacts = { ...EMPTY, claudeAccess: false };
    const p = guideProgress(f);
    expect(states(f)).toMatchObject({ claude: "blocked", video: "blocked", style: "current" });
    expect(p.current).toBe("style");
  });

  it("finishes when the first video is out", () => {
    const f: GuideFacts = { ...EMPTY, tokens: 1, project: { styleId: "s" }, setup: { done: 9, total: 9 }, channels: 1, videos: 1, approved: 1, sent: 1 };
    const p = guideProgress(f);
    expect(p.finished).toBe(true);
    expect(p.current).toBeNull();
    expect(p.done).toBe(8);
  });
});

describe("stepFromUrl", () => {
  it("reads a step's id and nothing else", () => {
    expect(stepFromUrl("channels")).toBe("channels");
    expect(stepFromUrl("")).toBeNull();
    expect(stepFromUrl("finish")).toBeNull();
  });
});
