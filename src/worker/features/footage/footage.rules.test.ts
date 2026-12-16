// Pure logic of footage jobs: still and take specs, and finding the footage app next to a voice key.
import { describe, expect, it } from "vitest";
import { parseModalKey } from "../../integrations/modal";
import { DEFAULT_SEEDS, footageAccount, footageVerdict, stillItems, stillModel, takeSpecs } from "./footage.rules";

describe("stillItems", () => {
  it("makes every shot at every seed with the look appended", () => {
    const items = stillItems({ look: "LOOK", shots: { chapel: "A flooded chapel.", moth: "A giant moth." } });
    expect(items).toHaveLength(2 * DEFAULT_SEEDS.length);
    expect(items[0]).toEqual({ name: "chapel-s11.png", prompt: "A flooded chapel. LOOK", seed: 11 });
    expect(items.map((i) => i.name)).toContain("moth-s44.png");
  });
  it("takes custom seeds", () => {
    expect(stillItems({ look: "L", shots: { a: "x" }, seeds: [5, 6] }).map((i) => i.name)).toEqual(["a-s5.png", "a-s6.png"]);
  });
  it("refuses bad names, empty prompts, repeated seeds and too many stills", () => {
    expect(() => stillItems({ look: "L", shots: { "Bad Name": "x" } })).toThrow(/lowercase/);
    expect(() => stillItems({ look: "L", shots: { a: "" } })).toThrow(/empty/);
    expect(() => stillItems({ look: "", shots: { a: "x" } })).toThrow(/look/);
    expect(() => stillItems({ look: "L", shots: { a: "x" }, seeds: [1, 1] })).toThrow(/once/);
    const many = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`s${i}`, "x"]));
    expect(() => stillItems({ look: "L", shots: many })).toThrow(/at most 40/);
  });
});

describe("stillModel", () => {
  it("is flux unless a request names zimage, and refuses anything else", () => {
    expect(stillModel(undefined)).toBe("flux");
    expect(stillModel("")).toBe("flux");
    expect(stillModel("ZImage")).toBe("zimage");
    expect(() => stillModel("sdxl")).toThrow(/flux or zimage/);
  });
});

describe("takeSpecs", () => {
  const stills = ["chapel-s11.png", "moth-s22.png"];
  it("uses the picked still, appends the motion look and defaults the seed to 7", () => {
    const t = takeSpecs({ motion_look: "ML", takes: { a: { still: "chapel-s11.png", prompts: ["drift in", "reach the altar"] } } }, stills);
    expect(t).toEqual([{ name: "a", still: "chapel-s11.png", seed: 7, motion: "calm", prompts: ["drift in ML", "reach the altar ML"] }]);
  });
  it("keeps an action take and refuses an unknown motion", () => {
    const t = takeSpecs({ motion_look: "ML", takes: { door: { still: "moth-s22.png", prompts: ["the door swings open"], motion: "Action" } } }, stills);
    expect(t[0].motion).toBe("action");
    expect(() => takeSpecs({ motion_look: "ML", takes: { a: { still: "moth-s22.png", prompts: ["x"], motion: "fast" } } }, stills)).toThrow(/calm or action/);
  });
  it("refuses a still the job does not have, and too many prompts", () => {
    expect(() => takeSpecs({ motion_look: "ML", takes: { a: { still: "nope.png", prompts: ["x"] } } }, stills)).toThrow(/has no "nope.png"/);
    expect(() => takeSpecs({ motion_look: "ML", takes: { a: { still: "moth-s22.png", prompts: ["1", "2", "3", "4"] } } }, stills)).toThrow(/1 to 3/);
  });
  it("caps clips per job", () => {
    const takes = Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`t${i}`, { still: "moth-s22.png", prompts: ["1", "2", "3"] }]));
    expect(() => takeSpecs({ motion_look: "ML", takes }, stills)).toThrow(/at most 12/);
  });
});

describe("footageAccount", () => {
  it("points at vf-footage on the same workspace with the same token", () => {
    const a = footageAccount(parseModalKey("pool1", "https://ws--vf-tts-web.modal.run#ak-1.as-2"));
    expect(a.url).toBe("https://ws--vf-footage-web.modal.run");
    expect(a.keyId).toBe("ak-1");
    expect(a.secret).toBe("as-2");
  });
  it("refuses a key that is not a voice-app key", () => {
    expect(() => footageAccount(parseModalKey("x", "https://ws--other.modal.run#a.b"))).toThrow(/vf-tts/);
  });
});

describe("quiet jobs and limits", () => {
  it("reads what Modal says, with done meaning finish the job", () => {
    expect(footageVerdict("pool1", { httpStatus: 200, status: "failed", error: "OOM" })).toEqual({ kind: "fail", reason: "The job failed on pool1: OOM" });
    expect(footageVerdict("pool1", { httpStatus: 200, status: "done" })).toEqual({ kind: "finish" });
    expect(footageVerdict("pool1", { httpStatus: 404 })).toEqual({ kind: "fail", reason: "pool1 no longer knows this job." });
    expect(footageVerdict("pool1", { httpStatus: 200 })).toEqual({ kind: "wait" });
  });
});
