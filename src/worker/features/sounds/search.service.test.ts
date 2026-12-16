// Searching sounds: the full-text query and the score of a match.
import { describe, expect, it } from "vitest";
import type { SoundView } from "../../../../shared/contracts/sounds";
import { ftsQuery, scoreSound, wordsOf } from "./search.service";

describe("ftsQuery", () => {
  it("turns words into prefix terms and adds synonyms", () => {
    const q = ftsQuery(["whoosh"], false);
    expect(q).toContain('"whoosh"*');
    expect(q).toContain('"swoosh"*');
    expect(q.startsWith("(")).toBe(true);
  });
  it("joins words with AND or OR and drops unsafe characters", () => {
    expect(ftsQuery(["door", 'sl"am*'], true)).toBe('"door"* AND "slam"*'.replace('"slam"*', ftsQuery(["slam"], true)));
    expect(ftsQuery(["a", "-", ""], false)).toBe("");
  });
});

describe("wordsOf and scoreSound", () => {
  const sound = {
    name: "Paper whoosh",
    slug: "paper-whoosh",
    aliases: [],
    tags: ["transition"],
    useFor: "",
    category: "whooshes",
    description: "",
    notes: "",
    source: "",
    credit: "",
    library: "",
  } as unknown as SoundView;
  it("stems plurals and drops one-letter words", () => {
    expect(wordsOf("Glasses a Hits")).toEqual(["glass", "hit"]);
  });
  it("scores exact hits above synonyms, and a sound answering every word higher", () => {
    expect(scoreSound(sound, [])).toEqual({ score: 0, matched: [] });
    const exact = scoreSound(sound, ["paper"]);
    const synonym = scoreSound(sound, ["swish"]);
    expect(exact.matched).toEqual(["paper"]);
    expect(exact.score).toBeGreaterThan(synonym.score);
    expect(scoreSound(sound, ["paper", "zebra"]).score).toBeLessThan(exact.score);
  });
});
