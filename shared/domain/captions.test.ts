import { describe, expect, it } from "vitest";
import {
  captionFor,
  captionLength,
  captionProblems,
  cleanHashtags,
  composeCaption,
  missingCaptions,
  normalizeCaptions,
  youtubeCategoryOf,
  youtubeLanguage,
} from "./captions";

describe("captions", () => {
  it("cleans hashtags: no #, no spaces, no duplicates, Arabic kept", () => {
    expect(cleanHashtags("#Cats, dogs  #cats ،قطط #")).toEqual(["Cats", "dogs", "قطط"]);
    expect(cleanHashtags(["#a b", "a"])).toEqual(["ab", "a"]);
  });

  it("normalizes: drops unknown platforms and empty entries, no title on TikTok", () => {
    const c = normalizeCaptions({
      youtube: { title: " T ", text: "x", hashtags: ["#Shorts"] },
      tiktok: { title: "no", text: "" },
      myspace: { text: "y" },
      instagram: { caption: "hi" },
    });
    expect(c).toEqual({ youtube: { title: "T", text: "x", hashtags: ["Shorts"] }, instagram: { title: "", text: "hi", hashtags: [] } });
  });

  it("composes text then hashtags", () => {
    expect(composeCaption("tiktok", { title: "", text: "Watch", hashtags: ["a", "b"] }).text).toBe("Watch\n\n#a #b");
    expect(composeCaption("tiktok", { title: "", text: "", hashtags: ["a"] }).text).toBe("#a");
  });

  it("falls back to the video title and description", () => {
    const v = { title: "Title", description: "Desc" };
    expect(captionFor({}, "youtube", v)).toEqual({ title: "Title", text: "Desc", hashtags: ["Shorts"] });
    expect(captionFor({}, "instagram", v).text).toBe("Title\n\nDesc");
  });

  it("counts YouTube descriptions in UTF-8 bytes (Arabic = 2)", () => {
    expect(captionLength("youtube", { title: "قطة", text: "قطة", hashtags: [] })).toEqual({ title: 3, text: 6 });
    const long = { title: "t", text: "ق".repeat(2600), hashtags: ["Shorts"] };
    expect(captionProblems("youtube", long).errors.join()).toMatch(/limit is 5000/);
    expect(captionProblems("instagram", { title: "", text: "ق".repeat(2600), hashtags: [] }).errors.join()).toMatch(/2200/);
  });

  it("flags limits and YouTube rules", () => {
    expect(captionProblems("youtube", { title: "", text: "a <b>", hashtags: [] }).errors).toHaveLength(2);
    expect(captionProblems("youtube", { title: "x".repeat(101), text: "", hashtags: ["Shorts"] }).errors.join()).toMatch(/101/);
    expect(captionProblems("youtube", { title: "x", text: "", hashtags: [] }).warnings.join()).toMatch(/Shorts/);
    expect(captionProblems("tiktok", { title: "", text: "a", hashtags: ["1", "2", "3", "4", "5", "6"] }).errors.join()).toMatch(/at most 5/);
    // Instagram takes 5 hashtags at most since December 2025.
    expect(captionProblems("instagram", { title: "", text: "a", hashtags: ["1", "2", "3", "4", "5", "6"] }).errors.join()).toMatch(/at most 5/);
    expect(captionProblems("instagram", { title: "", text: "a", hashtags: ["1", "2", "3", "4"] }).warnings.join()).toMatch(/3 or fewer/);
  });

  it("finds platforms without a caption, and YouTube's language and category", () => {
    expect(missingCaptions({ youtube: { title: "t", text: "", hashtags: [] } }, ["youtube", "tiktok"])).toEqual(["tiktok"]);
    expect(youtubeLanguage("ar-EG")).toBe("ar");
    expect(youtubeLanguage("en")).toBe("en");
    expect(youtubeCategoryOf("15")).toBe("15");
    expect(youtubeCategoryOf("999")).toBe("22");
  });
});
