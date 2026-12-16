// The pure rule of the activity feed: how many lines a session gets.
import { describe, expect, it } from "vitest";
import { activityLimit } from "./activity.rules";

describe("activityLimit", () => {
  it("is 30 when not given as a number", () => {
    expect(activityLimit(undefined)).toBe(30);
    expect(activityLimit("50")).toBe(30);
  });

  it("rounds and keeps it between 1 and 100", () => {
    expect(activityLimit(12.6)).toBe(13);
    expect(activityLimit(0)).toBe(1);
    expect(activityLimit(-5)).toBe(1);
    expect(activityLimit(500)).toBe(100);
  });
});
