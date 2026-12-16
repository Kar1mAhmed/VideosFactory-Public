// MCP tools for the image library: real photographs of the things videos talk
// about, logos of the companies they mention, and the textures styles use to
// blend them in. The library stores no files, only where to get each one and the
// words that find it again. Listed in mcp/registry.ts.
import { IMAGE_KINDS, IMAGE_RIGHTS } from "../../../../shared/contracts/images";
import { S, obj } from "../../mcp/schema";
import type { Tool } from "../../mcp/types";
import type { Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { text } from "../../platform/validate";
import { signLink } from "../settings";
import { imageFileName } from "./images.files";
import { IMAGE_FALLBACK, imageLine } from "./images.markdown";
import { kindOrNothing, rightsOrNothing } from "./images.rules";
import type { ImageRow } from "./images.repo";
import { addImage, getImageRow, listImages, markImagesUsed, reviseImage } from "./images.service";
import { imageView } from "./images.view";
import { type ImageSearch, rankImages } from "./search.service";

const KIND = {
  type: "string",
  enum: [...IMAGE_KINDS],
  description:
    "photo: a real image of a real thing. logo: the official logo of a company, brand or product, as its owner publishes it. texture: a surface (paper, grain, halftone, tape, fold) used to blend images into a style.",
};
const RIGHTS = {
  type: "string",
  enum: [...IMAGE_RIGHTS],
  description:
    "How sure the rights are. free: an open licence (CC0, CC BY, CC BY-SA, public domain) stated on the source page. press: published by the owner or maker for press use. trademark: a logo, used only to refer to its owner, unaltered. own: made by us. unclear: anything else, including news and social-media photos; a person must OK its use in a published video.",
};

const storedCopyLink = (env: Env, origin: string, id: string) => signLink(env, { origin: origin, purpose: "get", id: id, minutes: 120, path: "images" });

// Wikimedia refuses requests without a descriptive User-Agent, so every download command sends one.
const download = (file: string, url: string) => `curl -fsSL -A "VideosFactory/1.0 (image library)" -o "${file}" "${url}"`;

/** How a session gets one image: its link, the stored copy from before links if there is one, and the fallback. */
async function howToGet(env: Env, origin: string, row: ImageRow): Promise<string> {
  const file = imageFileName(row);
  const steps: string[] = [];
  if (row.file_url) steps.push(`\`\`\`bash\n${download(file, row.file_url)}\n\`\`\``);
  else steps.push("No file link was recorded for this image.");
  if (row.file_key)
    steps.push(
      `A copy was stored before the library kept links only${row.file_url ? "; use it if the link fails" : ""} (the link works for two hours):\n\n\`\`\`bash\n${download(file, await storedCopyLink(env, origin, row.id))}\n\`\`\``,
    );
  steps.push(IMAGE_FALLBACK);
  return steps.join("\n\n");
}

export const imageTools: Tool[] = [
  {
    name: "search_images",
    description:
      'Search the image library for a real photograph of a specific thing (a building, a yacht, a watch, a place), for the logo of a company or brand, or for a texture, ranked by how well each fits. Look here before searching the web: describe the subject in a few words. Pass `searches` to look for everything a video needs in one call. With no query it lists what passes the filters, so `kind: "logo"` alone lists every logo.',
    inputSchema: obj({
      query: S('The subject or what the image should show, e.g. "Antilia Mumbai", "Reliance logo", "paper grain"'),
      searches: {
        type: "array",
        maxItems: 12,
        description: "Several searches in one call. Each item takes the same fields as the top level.",
        items: obj({
          label: S("What this search is for, e.g. the shot"),
          query: S("Words to look for"),
          kind: KIND,
          tags_any: { type: "array", items: { type: "string" } },
          rights: RIGHTS,
          min_width: { type: "number" },
          limit: { type: "number" },
        }),
      },
      kind: KIND,
      tags_any: { type: "array", items: { type: "string" }, description: "Keep images that have at least one of these tags" },
      rights: RIGHTS,
      min_width: { type: "number", description: "Only images at least this many pixels wide. An image shown small in a scene does not need to be large." },
      limit: { type: "number", description: "How many results, 1 to 60. Default 12." },
    }),
    run: async (env, a) => {
      const items = Array.isArray(a.searches) && a.searches.length ? (a.searches as Record<string, unknown>[]).slice(0, 12) : [a];
      const parts: string[] = [];
      for (const item of items) {
        const opts: ImageSearch = {
          query: text(item.query, 120),
          kind: kindOrNothing(item.kind),
          tagsAny: Array.isArray(item.tags_any) ? item.tags_any.map((t) => text(t, 30)) : undefined,
          rights: rightsOrNothing(item.rights),
          minWidth: typeof item.min_width === "number" ? item.min_width : null,
          limit: typeof item.limit === "number" ? item.limit : undefined,
        };
        const found = rankImages((await listImages(env, { kind: opts.kind })).map(imageView), opts);
        const title = text(item.label, 80) || opts.query || "All images that pass the filters";
        if (!found.hits.length) {
          parts.push(
            `### ${title}\n\nNothing in the library fits. Search outside by the Real images and clips skill, and record what you use with \`add_image\`.`,
          );
          continue;
        }
        parts.push(`### ${title} (${found.total} found)\n\n${found.hits.map((h) => imageLine(h.image)).join("\n")}`);
      }
      parts.push(
        "Get the ones you pick with `get_images`: it gives each file's link, and what to do if a link has died. An image whose rights are `unclear` needs a person's OK before it goes into a published video.",
      );
      return parts.join("\n\n");
    },
  },
  {
    name: "get_images",
    description:
      "Get images from the library, by slug: each one's file link as a curl command, its source page, licence, credit line and the search terms that found it. The library stores no files, so a link can die: the reply says how to find the same picture or a similar one with its search terms, and a similar one is fine. Ask only for the images you are going to use: each call is counted as a use.",
    inputSchema: obj({ images: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 30, description: "Image slugs from search_images" } }, [
      "images",
    ]),
    run: async (env, a, actor) => {
      const wanted = Array.isArray(a.images) ? [...new Set(a.images.map((s) => text(s, 100)).filter(Boolean))].slice(0, 30) : [];
      if (!wanted.length) throw fail(400, "Name at least one image.");
      const out: string[] = [];
      const used: string[] = [];
      for (const w of wanted) {
        const row = await getImageRow(env, w).catch(() => null);
        if (!row) {
          out.push(`### \`${w}\`\n\nNot in the library.`);
          continue;
        }
        used.push(row.id);
        out.push(
          [
            `### ${row.name} (\`${row.slug}\`)`,
            `${row.kind === "photo" ? `Photograph${row.subject ? ` of ${row.subject}` : ""}` : row.kind === "logo" ? `Logo${row.subject ? ` of ${row.subject}` : ""}` : "Texture"}${row.width && row.height ? `, ${row.width}×${row.height}` : ""}. ${row.description}`,
            `- Source: ${row.source || "not recorded"}${row.source_url ? ` (${row.source_url})` : ""}\n- Search terms: ${row.search_terms || row.subject || row.name}\n- Author: ${row.author || "not recorded"}\n- Licence: ${row.license || "not recorded"} (rights: ${row.rights})\n- Credit line: ${row.credit || "none needed or not recorded"}`,
            row.rights === "unclear" ? "**Rights are unclear.** Say so in the video's notes and get a person's OK before the video is published." : "",
            row.notes ? `Notes: ${row.notes}` : "",
            await howToGet(env, actor.origin ?? "", row),
          ]
            .filter(Boolean)
            .join("\n\n"),
        );
      }
      await markImagesUsed(env, used);
      return out.join("\n\n");
    },
  },
  {
    name: "add_image",
    description:
      "Record an image in the library after you found one outside because nothing in the library fit: a real photograph of the thing a video is about, the logo of a company or brand a script names, or a texture. The library stores no file and nothing is uploaded: it keeps the direct link to the file, the page that states its licence, and the words you searched with, so a later session can download it again or, if the link dies, find the same picture or a similar one. Record where it came from honestly; the library is how the team knows what may be published. For a logo prefer the owner's own SVG or a large transparent PNG. Pictures only: a video clip is not recorded here (the Real images and clips skill says where).",
    inputSchema: obj(
      {
        kind: KIND,
        name: S('Short name, e.g. "Antilia from the street, clear sky"'),
        subject: S(
          'For a photo: the real thing it shows, as people search for it, e.g. "Antilia, Mumbai". For a logo: the company or brand, e.g. "Reliance Industries". Leave out for a texture.',
        ),
        description: S("What the image shows and what it is good for: the angle, what is visible, what is hidden, the light"),
        tags: { type: "array", items: { type: "string" }, description: "A few search words" },
        file_url: S(
          "The direct link to the image file you downloaded (opening it gives the picture itself), e.g. https://upload.wikimedia.org/…/Antilia.jpg. For Wikimedia Commons, https://commons.wikimedia.org/wiki/Special:FilePath/<file name> also works.",
        ),
        search_terms: S(
          'The words you searched with to find it, as a later session would type them, e.g. "Antilia Mumbai tower exterior". Several searches can be separated by ";".',
        ),
        width: { type: "number", description: "Width in pixels of the file at file_url" },
        height: { type: "number", description: "Height in pixels of the file at file_url" },
        source: S('Where it came from, e.g. "Wikimedia Commons", "Oceanco press kit"'),
        source_url: S("The page it came from, the one that states the licence (not the bare file link)"),
        author: S("Photographer or author, as the source names them"),
        license: S('Licence as the source states it, e.g. "CC BY 4.0", "Public domain", "Press use", "Unknown"'),
        credit: S('The credit line to show or write in the description, e.g. "Photo: DesiBoy101 / Wikimedia Commons / CC BY 4.0"'),
        rights: RIGHTS,
        notes: S("How you verified it shows the right subject, the date it was taken, a good crop or focal point, anything the next session should know"),
      },
      ["kind", "name", "description", "file_url", "source_url", "search_terms", "source", "license", "rights"],
    ),
    run: async (env, a, actor) => {
      const row = await addImage(
        env,
        {
          kind: a.kind,
          name: a.name,
          subject: a.subject,
          description: a.description,
          tags: a.tags,
          fileUrl: a.file_url,
          searchTerms: a.search_terms,
          width: a.width,
          height: a.height,
          source: a.source,
          sourceUrl: a.source_url,
          author: a.author,
          license: a.license,
          credit: a.credit,
          rights: a.rights,
          notes: a.notes,
        },
        actor,
      );
      return `Added \`${row.slug}\` to the library. Nothing to upload: the next session gets it from its link.\n\n${imageLine(imageView(row))}`;
    },
  },
  {
    name: "update_image",
    description:
      "Fix how an image in the library is described: its name, subject, description, tags, file link, search terms, size, source, author, licence, credit line, rights and notes. Use it when an image's link has died and you found the same picture (or a close one) elsewhere: save the new file_url and source_url, and the licence of the new source. Use it too when an image is hard to find, when you learn its licence, or when you learn something worth recording after using it. A clearly different picture is a new image: add it with add_image.",
    inputSchema: obj(
      {
        image: S("Image slug or id"),
        name: S("Short name"),
        subject: S("The real thing a photo shows"),
        description: S("What it shows and what it is good for"),
        tags: { type: "array", items: { type: "string" } },
        file_url: S("The direct link to the image file"),
        search_terms: S("The words that find it"),
        width: { type: "number" },
        height: { type: "number" },
        source: S("Where it came from"),
        source_url: S("The page it was downloaded from"),
        author: S("Photographer or author"),
        license: S("Licence as the source states it"),
        credit: S("Credit line"),
        rights: RIGHTS,
        notes: S("Verification, crop and use notes"),
      },
      ["image"],
    ),
    run: async (env, a, actor) => {
      const input: Record<string, unknown> = {};
      for (const [from, to] of Object.entries({
        name: "name",
        subject: "subject",
        description: "description",
        tags: "tags",
        file_url: "fileUrl",
        search_terms: "searchTerms",
        width: "width",
        height: "height",
        source: "source",
        source_url: "sourceUrl",
        author: "author",
        license: "license",
        credit: "credit",
        rights: "rights",
        notes: "notes",
      }))
        if (a[from] !== undefined) input[to] = a[from];
      const saved = await reviseImage(env, { image: text(a.image, 100), changes: input }, actor);
      return `Saved \`${saved.slug}\`.\n\n${imageLine(imageView(saved))}`;
    },
  },
];
