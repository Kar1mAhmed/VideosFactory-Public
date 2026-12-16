import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { signIn } from "../helpers/auth";
import { linksIn, pngBytes } from "../helpers/files";
import { api, apiOk, str } from "../helpers/http";
import { mcpCall, mcpOk } from "../helpers/mcp";
import { stable, stableText } from "../helpers/stable";

let member = "";

beforeAll(async () => {
  await signIn("admin");
  member = await signIn("member");
});

const EIFFEL = {
  kind: "photo",
  name: "Eiffel tower at night",
  subject: "Eiffel Tower, Paris",
  description: "From the Trocadero",
  file_url: "https://upload.example/Eiffel_night.jpg",
  source_url: "https://commons.example/eiffel",
  search_terms: "Eiffel tower night Trocadero",
  source: "Wikimedia Commons",
  license: "CC BY 4.0",
  credit: "Photo: A. Person / CC BY 4.0",
  rights: "free",
  tags: ["paris", "tower"],
};
const SIZE = { width: 2560, height: 1707 };

describe("the idea picture store (the one image upload left)", () => {
  it("stores a picture under its hash and refuses the wrong type or an empty file", async () => {
    const stored = await apiOk("POST", "/api/images/upload", { cookie: member, body: pngBytes(), headers: { "content-type": "image/png" } });
    expect(stable(stored)).toEqual({ key: expect.stringMatching(/^[a-z]+\/<sha256>\.png$/), contentType: "image/png", size: pngBytes().byteLength });
    const wrong = await api("POST", "/api/images/upload", { cookie: member, body: "hello", headers: { "content-type": "text/plain" } });
    expect(wrong.status).toBe(415);
    expect(wrong.json).toEqual({ error: "Upload a JPG, PNG, WebP or SVG image." });
    const empty = await api("POST", "/api/images/upload", { cookie: member, body: new Uint8Array(), headers: { "content-type": "image/png" } });
    expect(empty.json).toEqual({ error: "That file is empty." });
  });

  it("has no image library page API any more", async () => {
    expect((await api("GET", "/api/images", { cookie: member })).status).toBe(404);
    expect((await api("POST", "/api/images", { cookie: member, body: { kind: "photo", name: "x" } })).status).toBe(404);
  });
});

describe("image library through MCP", () => {
  it("records an image by its links and search terms, with nothing to upload, and gives the link back", async () => {
    const added = await mcpOk("add_image", { ...EIFFEL, ...SIZE });
    await expect(stableText(added)).toMatchFileSnapshot("__snapshots__/add_image.md");
    expect(linksIn(added)).toEqual([]);

    const got = await mcpOk("get_images", { images: ["eiffel-tower-at-night", "no-such-image"] });
    expect(stableText(got)).toContain(
      '- Search terms: Eiffel tower night Trocadero\n- Author: not recorded\n- Licence: CC BY 4.0 (rights: free)\n- Credit line: Photo: A. Person / CC BY 4.0\n\n```bash\ncurl -fsSL -A "VideosFactory/1.0 (image library)" -o "eiffel-tower-at-night.jpg" "https://upload.example/Eiffel_night.jpg"\n```\n\nIf the link fails, or there is none: search the web with the image\'s search terms',
    );
    expect(got).toContain("It does not have to be the exact file.");
    expect(got).toContain("### `no-such-image`\n\nNot in the library.");
  });

  it("asks a new image for its file link, its source page and its search terms", async () => {
    const { file_url: _f, ...noFile } = EIFFEL;
    expect(await mcpCall("add_image", { ...noFile, name: "No link" })).toMatchObject({ isError: true, text: expect.stringMatching(/^Give file_url/) });
    const { search_terms: _s, ...noTerms } = EIFFEL;
    expect(await mcpCall("add_image", { ...noTerms, name: "No terms" })).toMatchObject({ isError: true, text: expect.stringMatching(/^Give search_terms/) });
    expect(await mcpCall("add_image", { ...EIFFEL, kind: "painting" })).toMatchObject({ isError: true });
  });

  it("gives the copy stored before links as a fallback, and the fallback alone when there is no link", async () => {
    const added = await mcpOk("add_image", { ...EIFFEL, name: "Old stored tower" });
    expect(added).toContain("`old-stored-tower`");
    const stored = await apiOk("POST", "/api/images/upload", { cookie: member, body: pngBytes(), headers: { "content-type": "image/png" } });
    // An image from before: a stored copy, and no file link recorded.
    await env.DB.prepare("UPDATE images SET file_key = ?, content_type = 'image/png', file_url = '' WHERE slug = 'old-stored-tower'")
      .bind(str(stored.key))
      .run();

    const got = await mcpOk("get_images", { images: ["old-stored-tower"] });
    expect(got).toContain("No file link was recorded for this image.");
    expect(got).toContain("A copy was stored before the library kept links only (the link works for two hours):");
    const [copy] = linksIn(got);
    const file = await api("GET", copy);
    expect(file.status).toBe(200);
    expect(file.headers.get("content-type")).toBe("image/png");
    expect(file.bytes).toEqual(pngBytes());
    expect(await mcpOk("search_images", { query: "old stored tower" })).toContain("no file link: find it by its search terms");
  });

  it("finds images by their search terms", async () => {
    await mcpOk("add_image", {
      ...EIFFEL,
      kind: "texture",
      name: "Paper grain",
      subject: "",
      description: "Warm paper",
      search_terms: "riso newsprint scan",
      rights: "own",
      tags: ["paper"],
    });
    expect(stableText(await mcpOk("search_images", { query: "newsprint" }))).toMatchInlineSnapshot(`
      "### newsprint (1 found)

      - \`paper-grain\` **Paper grain** (texture, rights: own): Warm paper Search terms: riso newsprint scan. Licence: CC BY 4.0. Credit: Photo: A. Person / CC BY 4.0.

      Get the ones you pick with \`get_images\`: it gives each file's link, and what to do if a link has died. An image whose rights are \`unclear\` needs a person's OK before it goes into a published video."
    `);
    expect(stableText(await mcpOk("search_images", { query: "submarine" }))).toMatchInlineSnapshot(`
      "### submarine

      Nothing in the library fits. Search outside by the Real images and clips skill, and record what you use with \`add_image\`.

      Get the ones you pick with \`get_images\`: it gives each file's link, and what to do if a link has died. An image whose rights are \`unclear\` needs a person's OK before it goes into a published video."
    `);
  });

  it("saves a new link for an image whose link died", async () => {
    await mcpOk("add_image", { ...EIFFEL, kind: "logo", name: "Globex logo", subject: "Globex", description: "Flat logo", rights: "press" });
    expect(stableText(await mcpOk("update_image", { image: "globex-logo", file_url: "https://press.example/globex.svg", search_terms: "Globex logo svg" })))
      .toMatchInlineSnapshot(`
      "Saved \`globex-logo\`.

      - \`globex-logo\` **Globex logo** (logo, shows Globex, rights: press): Flat logo Search terms: Globex logo svg. Licence: CC BY 4.0. Credit: Photo: A. Person / CC BY 4.0."
    `);
    expect(await mcpCall("update_image", { image: "globex-logo" })).toMatchObject({ isError: true, text: "Pass at least one field to change." });
  });
});
