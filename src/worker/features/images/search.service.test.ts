// Ranking images for a search.
import { describe, expect, it } from "vitest";
import type { ImageView } from "../../../../shared/contracts/images";
import { rankImages } from "./search.service";

describe("rankImages", () => {
  const image = (o: Partial<ImageView>): ImageView =>
    ({
      id: "x",
      slug: "x",
      kind: "photo",
      name: "",
      subject: "",
      description: "",
      tags: [],
      searchTerms: "",
      width: 1000,
      rights: "free",
      notes: "",
      source: "",
      author: "",
      ...o,
    }) as ImageView;
  const images = [
    image({ slug: "antilia-street", name: "Antilia from the street", subject: "Antilia, Mumbai", width: 2000 }),
    image({ slug: "mumbai-skyline", name: "Mumbai skyline", description: "Antilia far away", tags: ["city"], rights: "unclear" }),
    image({ slug: "paper", name: "Paper grain", kind: "texture", searchTerms: "riso paper texture scan" }),
  ];
  it("ranks subject and name matches above description matches", () => {
    const { hits, total } = rankImages(images, { query: "antilia" });
    expect(total).toBe(2);
    expect(hits.map((h) => h.image.slug)).toEqual(["antilia-street", "mumbai-skyline"]);
    expect(hits[0].matched).toEqual(["antilia"]);
  });
  it("finds an image by the search terms that found it", () => {
    expect(rankImages(images, { query: "riso scan" }).hits.map((h) => h.image.slug)).toEqual(["paper"]);
  });
  it("filters by rights, width and tags, and lists everything without a query", () => {
    expect(rankImages(images, { rights: "unclear" }).hits.map((h) => h.image.slug)).toEqual(["mumbai-skyline"]);
    expect(rankImages(images, { minWidth: 1500 }).hits.map((h) => h.image.slug)).toEqual(["antilia-street"]);
    expect(rankImages(images, { tagsAny: [" CITY "] }).total).toBe(1);
    expect(rankImages(images, { limit: 1 })).toMatchObject({ total: 3, hits: [{ image: { slug: "antilia-street" } }] });
  });
});
